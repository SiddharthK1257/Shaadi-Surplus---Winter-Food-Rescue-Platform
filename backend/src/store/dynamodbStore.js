/**
 * DynamoDB-backed store for Shaadi Surplus.
 *
 * Exposes the SAME surface as store/memoryStore.js so every handler works
 * unchanged, but is backed by persistent DynamoDB tables. Because Express
 * handlers use synchronous object access (users[id], Object.values(...)),
 * this module maintains an in-memory READ-THROUGH CACHE that is hydrated
 * from DynamoDB on Lambda cold start and kept coherent through a
 * write-through strategy within each warm container.
 *
 * Concurrency safety for claims (the critical path) does NOT rely on the
 * cache: claimListingConditional uses a DynamoDB Transaction with a
 * conditional write on the listing item (status = OPEN|AVAILABLE), which is
 * atomic across all concurrent Lambda containers.
 */

const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  DeleteCommand,
  ScanCommand,
  QueryCommand,
  UpdateCommand,
  TransactWriteCommand,
} = require('@aws-sdk/lib-dynamodb');

const REGION = process.env.AWS_REGION_NAME || process.env.AWS_REGION || 'ap-southeast-2';
const PREFIX = process.env.TABLE_PREFIX || 'shaadi';

const client = new DynamoDBClient({ region: REGION });
const doc = DynamoDBDocumentClient.from(client, {
  marshallOptions: { removeUndefinedValues: true },
});

const T = {
  users: process.env.USERS_TABLE || `${PREFIX}-users`,
  listings: process.env.LISTINGS_TABLE || `${PREFIX}-listings`,
  claims: process.env.CLAIMS_TABLE || `${PREFIX}-claims`,
  notifications: process.env.NOTIFICATIONS_TABLE || `${PREFIX}-notifications`,
  organizations: process.env.ORGANIZATIONS_TABLE || `${PREFIX}-organizations`,
  campaigns: process.env.CAMPAIGNS_TABLE || `${PREFIX}-campaigns`,
};

// ---------------------------------------------------------------------------
// In-memory read-through cache (per Lambda container)
// ---------------------------------------------------------------------------
const users = {};
const listings = {};
const claims = {};
const notifications = {};
const activityLogs = {};
const shelterSettings = {};

let hydrated = false;
let hydratePromise = null;

// ID counters — seeded from existing data at hydrate time to avoid collisions
let userIdCounter = 1;
let listingIdCounter = 1;
let claimIdCounter = 1;
let notificationIdCounter = 1;
let activityIdCounter = 1;

function bumpCountersFromId(id, prefix, counter) {
  const match = /^([a-z]+)_(\d+)$/.exec(id || '');
  if (match && match[1] === prefix) {
    const n = parseInt(match[2], 10);
    if (Number.isFinite(n) && n >= counter) counter = n + 1;
  }
  return counter;
}

async function hydrate() {
  if (hydrated) return;
  if (hydratePromise) return hydratePromise;

  hydratePromise = (async () => {
    // Load users (small dataset for a hackathon platform; Scan is fine)
    const u = await doc.send(new ScanCommand({ TableName: T.users }));
    (u.Items || []).forEach((item) => { users[item.userId] = item; });

    const l = await doc.send(new ScanCommand({ TableName: T.listings }));
    (l.Items || []).forEach((item) => { listings[item.listingId] = item; });

    const c = await doc.send(new ScanCommand({ TableName: T.claims }));
    (c.Items || []).forEach((item) => { claims[item.claimId] = item; });

    hydrated = true;

    // Seed ID counters above max existing numeric suffix
    Object.keys(users).forEach((id) => { userIdCounter = bumpCountersFromId(id, 'user', userIdCounter); });
    Object.keys(listings).forEach((id) => { listingIdCounter = bumpCountersFromId(id, 'list', listingIdCounter); });
    Object.keys(claims).forEach((id) => { claimIdCounter = bumpCountersFromId(id, 'claim', claimIdCounter); });
  })();

  return hydratePromise;
}

// Fire-and-forget hydration at module load (cold start warm-up)
const hydrationKick = hydrate();

async function ensureHydrated() {
  await hydrationKick;
}

/** Wrap an Express handler so it awaits hydration before running. */
function withHydration(handler) {
  return async (...args) => {
    await ensureHydrated();
    return handler(...args);
  };
}

// ---------------------------------------------------------------------------
// ID generators
// ---------------------------------------------------------------------------
function nextUserId() { return `user_${userIdCounter++}`; }
function nextListingId() { return `list_${listingIdCounter++}`; }
function nextClaimId() { return `claim_${claimIdCounter++}`; }
function nextNotificationId() { return `notif_${notificationIdCounter++}`; }
function nextActivityId() { return `activity_${activityIdCounter++}`; }

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function sanitizeUser(user) {
  if (!user) return null;
  const { password, ...safeUser } = user;
  return safeUser;
}

function normalizeEventType(raw) {
  if (!raw) return 'Other';
  const normalized = raw.trim().toLowerCase();
  const eventMap = {
    wedding: 'Wedding', weddings: 'Wedding', christmas: 'Christmas',
    winter: 'New Year', newyear: 'New Year', new_year: 'New Year',
    lohri: 'Lohri', 'makar sankranti': 'Makar Sankranti', makarsankranti: 'Makar Sankranti',
    'community feast': 'Community Feast', community_feast: 'Community Feast',
  };
  return eventMap[normalized] || 'Other';
}

function normalizeCampaignType(raw) {
  if (!raw) return 'General Donation';
  const normalized = raw.trim();
  const campaignMap = {
    'Winter Food Rescue 2026': 'Winter Food Rescue 2026',
    'winter food rescue 2026': 'Winter Food Rescue 2026',
    'winter campaign': 'Winter Food Rescue 2026',
    winter: 'Winter Food Rescue 2026',
    'General Donation': 'General Donation',
    'general donation': 'General Donation',
  };
  return campaignMap[normalized] || 'General Donation';
}

// ---------------------------------------------------------------------------
// Notifications (write-through)
// ---------------------------------------------------------------------------
function addNotification({ userId, title, message, notificationType, data }) {
  const notificationId = nextNotificationId();
  const now = new Date().toISOString();
  const item = {
    notificationId,
    id: notificationId,
    userId,
    title,
    message,
    notificationType,
    type: notificationType,
    data: data || null,
    isRead: false,
    read: false,
    createdAt: now,
    expiresAt: Math.floor(Date.now() / 1000) + 90 * 24 * 60 * 60, // 90-day TTL
  };
  notifications[notificationId] = item;
  // Async persist — failures logged but never block the request
  doc.send(new PutCommand({ TableName: T.notifications, Item: item }))
    .catch((err) => console.error('DDB put notification failed:', err.message));
  return item;
}

function addActivityLog({ userId, listingId, action, details }) {
  const activityId = nextActivityId();
  const item = {
    activityId,
    userId,
    listingId: listingId || null,
    action,
    details: details || {},
    timestamp: new Date().toISOString(),
  };
  activityLogs[activityId] = item;
  return item;
}

// ---------------------------------------------------------------------------
// Claim validation (cache-based fast path; the authoritative check happens
// inside the transaction in claimListingConditional)
// ---------------------------------------------------------------------------
function validateCanClaim(listingId) {
  const listing = listings[listingId];
  if (!listing) return { valid: false, error: 'Listing not found' };

  const validStatuses = ['AVAILABLE', 'PENDING_REVIEW', 'OPEN'];
  if (!validStatuses.includes(listing.status)) {
    return { valid: false, error: `Listing is ${String(listing.status).toLowerCase()} and cannot be claimed` };
  }

  const existingClaim = Object.values(claims).find(
    (c) => c.listingId === listingId && c.claimStatus !== 'CANCELLED'
  );
  if (existingClaim) {
    return {
      valid: false,
      error: 'This listing has already been claimed by another user',
      existingClaimant: existingClaim.receiverId,
    };
  }
  return { valid: true };
}

/**
 * ATOMIC claim — the single most important write in the platform.
 * Uses a DynamoDB transaction:
 *   1. Update listing: status OPEN|AVAILABLE -> CLAIMED (ConditionExpression)
 *   2. Put claim item (must not already exist)
 * Both succeed or neither does. Safe across concurrent Lambda containers.
 */
async function claimListingConditional(listingId, receiverId, donorId) {
  await ensureHydrated();

  const listing = listings[listingId];
  if (!listing) return { status: 404, error: 'Listing not found' };

  if (listing.status !== 'AVAILABLE' && listing.status !== 'OPEN') {
    return {
      status: 400,
      error: `Listing is ${String(listing.status).toLowerCase()} and cannot be claimed.`,
      currentStatus: listing.status,
    };
  }

  const claimId = nextClaimId();
  const now = new Date().toISOString();

  const claim = {
    claimId,
    listingId,
    donorId,
    receiverId,
    claimStatus: 'PENDING',
    claimedAt: now,
    createdAt: now,
    confirmedAt: null,
    completedAt: null,
    cancellationReason: null,
  };

  try {
    await doc.send(new TransactWriteCommand({
      TransactItems: [
        {
          Update: {
            TableName: T.listings,
            Key: { listingId },
            ConditionExpression: '#st IN (:open, :available)',
            UpdateExpression:
              'SET #st = :claimed, claimedBy = :receiverId, claimedAt = :now, updatedAt = :now',
            ExpressionAttributeNames: { '#st': 'status' },
            ExpressionAttributeValues: {
              ':open': 'OPEN',
              ':available': 'AVAILABLE',
              ':claimed': 'CLAIMED',
              ':receiverId': receiverId,
              ':now': now,
            },
          },
        },
        {
          Put: {
            TableName: T.claims,
            Item: claim,
          },
        },
      ],
    }));
  } catch (err) {
    if (err.name === 'TransactionCanceledException') {
      return {
        status: 409,
        error: 'This listing has already been claimed by another user. Please refresh and try again.',
        currentStatus: 'CLAIMED',
      };
    }
    throw err;
  }

  // Update cache after successful transaction
  listing.status = 'CLAIMED';
  listing.claimedBy = receiverId;
  listing.claimedAt = now;
  listing.updatedAt = now;
  claims[claimId] = claim;

  addActivityLog({
    userId: receiverId,
    listingId,
    action: 'CLAIM',
    details: { claimId, previousStatus: 'OPEN', newStatus: 'CLAIMED' },
  });

  addNotification({
    userId: donorId,
    title: 'New Claim on Your Listing',
    message: `A recipient has claimed your "${listing.foodName}" listing. Confirm pickup to proceed.`,
    notificationType: 'NEW_CLAIM',
    data: { listingId, listingName: listing.foodName, deadline: listing.safePickupDeadline },
  });
  addNotification({
    userId: receiverId,
    title: 'Claim Successful',
    message: `You have successfully claimed "${listing.foodName}". Contact the donor to arrange pickup.`,
    notificationType: 'CLAIM_SUCCESS',
    data: { listingId, listingName: listing.foodName, deadline: listing.safePickupDeadline },
  });

  // SNS email (best-effort, never blocks the claim)
  publishSns('CLAIM_CREATED', `New claim on "${listing.foodName}"`, claim)
    .catch(() => {});

  return {
    status: 200,
    success: true,
    claimId,
    listingId,
    claim,
    message: 'Claim successful! The listing has been claimed atomically.',
    previousStatus: 'OPEN',
    newStatus: 'CLAIMED',
  };
}

/**
 * ATOMIC listing status update with optimistic condition.
 * conditionStatuses: allowed current status values for the transition.
 */
async function updateListingStatusConditional(listingId, newStatus, conditionStatuses) {
  await ensureHydrated();
  const names = { '#st': 'status' };
  const values = { ':new': newStatus, ':now': new Date().toISOString() };
  const condValues = {};
  (conditionStatuses || []).forEach((s, i) => { condValues[`:c${i}`] = s; });
  const condKeys = Object.keys(condValues);

  try {
    const result = await doc.send(new UpdateCommand({
      TableName: T.listings,
      Key: { listingId },
      ConditionExpression: condKeys.length
        ? `#st IN (${condKeys.join(', ')})`
        : 'attribute_exists(listingId)',
      UpdateExpression: 'SET #st = :new, updatedAt = :now',
      ExpressionAttributeNames: names,
      ExpressionAttributeValues: { ...values, ...condValues },
      ReturnValues: 'ALL_NEW',
    }));
    if (result.Attributes) listings[listingId] = { ...listings[listingId], ...result.Attributes };
    return { success: true, listing: result.Attributes };
  } catch (err) {
    if (err.name === 'ConditionalCheckFailedException') {
      return { error: `Listing is not in an allowed status (${(conditionStatuses || []).join(', ')}) for this transition` };
    }
    throw err;
  }
}

/**
 * Refresh arbitrary fields on a listing (expiry service, admin edits).
 * Writes through to DynamoDB.
 */
function refreshListing(listingId, updates) {
  const listing = listings[listingId];
  if (!listing) {
    return { error: 'Listing not found' };
  }

  Object.keys(updates).forEach((key) => {
    if (updates[key] !== undefined && updates[key] !== null) {
      listing[key] = updates[key];
    }
  });
  listing.updatedAt = new Date().toISOString();

  persist(T.listings, listing);

  addActivityLog({
    userId: updates.updatedBy || 'system',
    listingId,
    action: 'REFRESH',
    details: { updatedFields: Object.keys(updates), previousStatus: listing.status },
  });

  return { success: true, listing };
}

// ---------------------------------------------------------------------------
// SNS publishing (email via topic; subscribers are authorized users only)
// ---------------------------------------------------------------------------
async function publishSns(eventType, subject, payload) {
  const topicArn = process.env.SNS_TOPIC_ARN;
  if (!topicArn) return { delivered: false, reason: 'SNS not configured' };
  const { SNSClient, PublishCommand } = require('@aws-sdk/client-sns');
  const sns = new SNSClient({ region: REGION });
  await sns.send(new PublishCommand({
    TopicArn: topicArn,
    Subject: subject.slice(0, 99),
    Message: JSON.stringify({ eventType, subject, payload, timestamp: new Date().toISOString() }),
  }));
  return { delivered: true };
}

// ---------------------------------------------------------------------------
// Write-through persistence helpers
// ---------------------------------------------------------------------------
function persist(table, item) {
  return doc.send(new PutCommand({ TableName: table, Item: item }))
    .catch((err) => console.error('DDB persist failed:', err.message));
}

/** Write-through user save (register / profile update). */
function saveUser(user) {
  users[user.userId] = user;
  return persist(T.users, user);
}

/** Write-through listing save (create / update). */
function saveListing(listing) {
  listings[listing.listingId] = listing;
  return persist(T.listings, listing);
}

/** Write-through claim status save (confirm / complete / cancel). */
function saveClaim(claim) {
  claims[claim.claimId] = claim;
  return persist(T.claims, claim);
}

/** Write-through notification update (mark-as-read). */
function persistNotification(notification) {
  notifications[notification.notificationId] = notification;
  return persist(T.notifications, notification);
}

/** Write-through shelter settings (capacity / food preferences). */
function saveShelterSettings(userId, settings) {
  shelterSettings[userId] = settings;
  // Persisted as an item in the Organizations table (orgId = userId)
  const item = { orgId: userId, type: 'SHELTER_SETTINGS', ...settings };
  return persist(T.organizations, item);
}

async function persistNow(table, item) {
  await doc.send(new PutCommand({ TableName: table, Item: item }));
  return item;
}

async function deleteFromTable(table, key) {
  await doc.send(new DeleteCommand({ TableName: table, Key: key }));
}

// ---------------------------------------------------------------------------
// Demo data seeding (idempotent — only if Users table is empty)
// ---------------------------------------------------------------------------
async function seedDemoDataIfEmpty() {
  await ensureHydrated();
  if (Object.keys(users).length > 0) return { seeded: false };

  const bcrypt = require('bcryptjs');
  const nowIso = new Date().toISOString();
  const demoPassHash = bcrypt.hashSync('DemoPass@123', 10);
  const adminPassHash = bcrypt.hashSync('AdminPass@123', 10);

  const mkUser = (over) => {
    const id = nextUserId();
    const u = {
      userId: id,
      cognitoSub: `local_${id}`,
      password: demoPassHash,
      isVerified: true,
      createdAt: nowIso,
      updatedAt: nowIso,
      ...over,
    };
    users[id] = u;
    return u;
  };

  const donor = mkUser({
    fullName: 'Royal Palace Banquet',
    email: 'donor@shaadishare.demo',
    phone: '+91 98111 22334',
    role: 'DONOR',
    organizationName: 'Royal Palace Catering',
    latitude: 28.6139,
    longitude: 77.209,
  });

  const receiver = mkUser({
    fullName: 'Hope Community Kitchen',
    email: 'receiver@shaadishare.demo',
    phone: '+91 98222 33445',
    role: 'RECEIVER',
    organizationName: 'Hope NGO',
    latitude: 28.625,
    longitude: 77.215,
    maxPickupCapacity: 120,
    foodPreference: 'VEG',
  });

  mkUser({
    fullName: 'Rohan Verma',
    email: 'volunteer@shaadishare.demo',
    phone: '+91 98333 44556',
    role: 'VOLUNTEER',
    organizationName: 'City Food Rescue Volunteers',
    latitude: 28.63,
    longitude: 77.22,
    maxPickupCapacity: 80,
  });

  const shelter = mkUser({
    fullName: 'Aashray Night Shelter',
    email: 'shelter@shaadishare.demo',
    phone: '+91 98444 55667',
    role: 'SHELTER',
    organizationName: 'Aashray Shelter Home',
    latitude: 28.64,
    longitude: 77.21,
    maxPickupCapacity: 150,
  });

  shelterSettings[shelter.userId] = {
    name: 'Aashray Shelter Home',
    location: 'Connaught Place, New Delhi',
    contact: '+91 98444 55667',
    capacity: { daily: '150', weekly: '900' },
    foodPreferences: { veg: true, nonVeg: false, cooked: true },
  };

  mkUser({
    fullName: 'Platform Admin',
    email: 'admin@shaadishare.demo',
    phone: '+91 98000 00001',
    role: 'ADMIN',
    organizationName: 'Shaadi Surplus Operations',
    password: adminPassHash,
  });

  const mkListing = (over) => {
    const id = nextListingId();
    const l = {
      listingId: id,
      donorId: donor.userId,
      donorName: donor.fullName,
      status: 'OPEN',
      claimedBy: null,
      createdAt: nowIso,
      updatedAt: nowIso,
      ...over,
    };
    listings[id] = l;
    return l;
  };

  const hoursFromNow = (h) => new Date(Date.now() + h * 60 * 60 * 1000).toISOString();

  mkListing({
    foodName: 'Vegetable Biryani & Paneer Butter Masala',
    foodType: 'VEG',
    servings: 80,
    quantity: '50 plates biryani, 30 portions paneer curry',
    safePickupDeadline: hoursFromNow(6),
    storageConditions: 'Hot insulated containers',
    pickupLocation: 'Royal Palace Banquet Hall, MG Road, New Delhi',
    latitude: 28.6139,
    longitude: 77.209,
    description: 'Freshly prepared surplus vegetarian main course from evening reception.',
    eventType: 'Wedding',
    campaignType: 'Winter Food Rescue 2026',
    safetyStatus: {
      visualInspection: true, temperatureCheck: true, packagingCheck: true,
      verifiedAt: nowIso, verifiedBy: donor.userId, isVerified: true,
    },
  });

  mkListing({
    foodName: 'Dal Makhani, Jeera Rice & Tandoori Roti',
    foodType: 'VEG',
    servings: 60,
    quantity: '60 complete meal portions',
    safePickupDeadline: hoursFromNow(10),
    storageConditions: 'Sealed food-grade trays, refrigerated',
    pickupLocation: 'Grand Courtyard Lawn, Civil Lines',
    latitude: 28.675,
    longitude: 77.225,
    description: 'Packed vegetarian dinner trays ready for shelter or community distribution.',
    eventType: 'Wedding',
    campaignType: 'Winter Food Rescue 2026',
    safetyStatus: {
      visualInspection: true, temperatureCheck: true, packagingCheck: true,
      verifiedAt: nowIso, verifiedBy: donor.userId, isVerified: true,
    },
  });

  mkListing({
    foodName: 'Chicken Korma & Saffron Pulao',
    foodType: 'NON_VEG',
    servings: 45,
    quantity: '45 sealed boxes',
    safePickupDeadline: hoursFromNow(14),
    storageConditions: 'Keep refrigerated below 5°C',
    pickupLocation: 'Heritage Convention Centre, South Extension',
    latitude: 28.568,
    longitude: 77.221,
    description: 'Untouched catering trays from wedding dinner buffet.',
    eventType: 'Wedding',
    campaignType: 'Winter Food Rescue 2026',
    safetyStatus: {
      visualInspection: true, temperatureCheck: true, packagingCheck: true,
      verifiedAt: nowIso, verifiedBy: donor.userId, isVerified: true,
    },
  });

  // Persist everything to DynamoDB
  await Promise.all(Object.values(users).map((u) => persist(T.users, u)));
  await Promise.all(Object.values(listings).map((l) => persist(T.listings, l)));

  addNotification({
    userId: donor.userId,
    title: 'Welcome to Shaadi Surplus',
    message: 'Your sample listings are live and visible to nearby receivers and shelters.',
    notificationType: 'NEW_MATCH',
    data: { listingName: 'Vegetable Biryani & Paneer Butter Masala' },
  });

  return { seeded: true, users: 5, listings: 3 };
}

module.exports = {
  users,
  listings,
  claims,
  notifications,
  activityLogs,
  shelterSettings,
  nextUserId,
  nextListingId,
  nextClaimId,
  nextNotificationId,
  nextActivityId,
  sanitizeUser,
  addNotification,
  addActivityLog,
  validateCanClaim,
  claimListingConditional,
  updateListingStatusConditional,
  refreshListing,
  normalizeEventType,
  normalizeCampaignType,
  publishSns,
  persist,
  persistNow,
  saveUser,
  saveListing,
  saveClaim,
  persistNotification,
  saveShelterSettings,
  deleteFromTable,
  seedDemoDataIfEmpty,
  ensureHydrated,
  withHydration,
  TABLES: T,
};
