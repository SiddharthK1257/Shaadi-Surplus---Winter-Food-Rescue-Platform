const bcrypt = require('bcryptjs');

const users = {};
const listings = {};
const claims = {};
const notifications = {};
const activityLogs = {};
const shelterSettings = {};

// Counters for generating unique IDs
let userIdCounter = 1;
let listingIdCounter = 1;
let claimIdCounter = 1;
let notificationIdCounter = 1;
let activityIdCounter = 1;

function nextUserId() {
  return `user_${userIdCounter++}`;
}

function nextListingId() {
  return `list_${listingIdCounter++}`;
}

/**
 * Map event type string to standardized value
 */
function normalizeEventType(raw) {
  if (!raw) return 'Other';
  const normalized = raw.trim().toLowerCase();
  const eventMap = {
    wedding: 'Wedding',
    weddings: 'Wedding',
    christmas: 'Christmas',
    winter: 'New Year',
    newyear: 'New Year',
    new_year: 'New Year',
    lohri: 'Lohri',
    'makar sankranti': 'Makar Sankranti',
    makarsankranti: 'Makar Sankranti',
    'community feast': 'Community Feast',
    community_feast: 'Community Feast',
  };
  return eventMap[normalized] || 'Other';
}

/**
 * Map campaign type string to standardized value
 */
function normalizeCampaignType(raw) {
  if (!raw) return 'General Donation';
  const normalized = raw.trim();
  const campaignMap = {
    'Winter Food Rescue 2026': 'Winter Food Rescue 2026',
    'winter food rescue 2026': 'Winter Food Rescue 2026',
    'winter campaign': 'Winter Food Rescue 2026',
    'winter': 'Winter Food Rescue 2026',
    'General Donation': 'General Donation',
    'general donation': 'General Donation',
  };
  return campaignMap[normalized] || 'General Donation';
}

function nextClaimId() {
  return `claim_${claimIdCounter++}`;
}

function nextNotificationId() {
  return `notif_${notificationIdCounter++}`;
}

function nextActivityId() {
  return `activity_${activityIdCounter++}`;
}

function sanitizeUser(user) {
  if (!user) return null;
  const { password, ...safeUser } = user;
  return safeUser;
}

function addNotification({ userId, title, message, notificationType, data }) {
  const notificationId = nextNotificationId();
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
    createdAt: new Date().toISOString()
  };
  notifications[notificationId] = item;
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
    timestamp: new Date().toISOString()
  };
  activityLogs[activityId] = item;
  return item;
}

function validateCanClaim(listingId) {
  const listing = listings[listingId];
  if (!listing) {
    return { valid: false, error: 'Listing not found' };
  }

  const validStatuses = ['AVAILABLE', 'PENDING_REVIEW', 'OPEN'];
  if (!validStatuses.includes(listing.status)) {
    return { valid: false, error: `Listing is ${listing.status.toLowerCase()} and cannot be claimed` };
  }

  const existingClaim = Object.values(claims).find(
    c => c.listingId === listingId && c.claimStatus !== 'CANCELLED'
  );

  if (existingClaim) {
    return {
      valid: false,
      error: 'This listing has already been claimed by another user',
      existingClaimant: existingClaim.receiverId
    };
  }

  return { valid: true };
}

function claimListingConditional(listingId, receiverId, donorId) {
  const listing = listings[listingId];
  if (!listing) {
    return { status: 404, error: 'Listing not found' };
  }

  if (listing.status !== 'AVAILABLE' && listing.status !== 'OPEN') {
    return {
      status: 400,
      error: `Listing is ${listing.status.toLowerCase()} and cannot be claimed.`,
      currentStatus: listing.status
    };
  }

  const existingClaim = Object.values(claims).find(
    c => c.listingId === listingId && c.claimStatus !== 'CANCELLED'
  );

  if (existingClaim) {
    return {
      status: 409,
      error: 'This listing has already been claimed by another user. Please refresh and try again.',
      currentStatus: listing.status,
      existingClaimant: existingClaim.receiverId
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
    cancellationReason: null
  };

  claims[claimId] = claim;

  listing.status = 'CLAIMED';
  listing.claimedBy = receiverId;
  listing.claimedAt = now;
  listing.updatedAt = now;

  addActivityLog({
    userId: receiverId,
    listingId,
    action: 'CLAIM',
    details: { claimId, previousStatus: 'OPEN', newStatus: 'CLAIMED' }
  });

  addNotification({
    userId: donorId,
    title: 'New Claim on Your Listing',
    message: `A recipient has claimed your "${listing.foodName}" listing. Confirm pickup to proceed.`,
    notificationType: 'NEW_CLAIM',
    data: { listingId, listingName: listing.foodName, deadline: listing.safePickupDeadline }
  });

  addNotification({
    userId: receiverId,
    title: 'Claim Successful',
    message: `You have successfully claimed "${listing.foodName}". Contact the donor to arrange pickup.`,
    notificationType: 'CLAIM_SUCCESS',
    data: { listingId, listingName: listing.foodName, deadline: listing.safePickupDeadline }
  });

  return {
    status: 200,
    success: true,
    claimId,
    listingId,
    claim,
    message: 'Claim successful! The listing has been claimed atomically.',
    previousStatus: 'OPEN',
    newStatus: 'CLAIMED'
  };
}

function refreshListing(listingId, updates) {
  const listing = listings[listingId];
  if (!listing) {
    return { error: 'Listing not found' };
  }

  Object.keys(updates).forEach(key => {
    if (updates[key] !== undefined && updates[key] !== null) {
      listing[key] = updates[key];
    }
  });
  listing.updatedAt = new Date().toISOString();

  addActivityLog({
    userId: updates.updatedBy || 'system',
    listingId,
    action: 'REFRESH',
    details: { updatedFields: Object.keys(updates), previousStatus: listing.status }
  });

  return { success: true, listing };
}

function seedDemoData() {
  if (Object.keys(users).length > 0) return;

  const now = new Date();
  const nowIso = now.toISOString();
  const demoPassHash = bcrypt.hashSync('DemoPass@123', 10);
  const adminPassHash = bcrypt.hashSync('AdminPass@123', 10);

  const donorId = nextUserId();
  users[donorId] = {
    userId: donorId,
    cognitoSub: `cog_${donorId}`,
    fullName: 'Royal Palace Banquet',
    email: 'donor@shaadishare.demo',
    phone: '+91 98111 22334',
    role: 'DONOR',
    organizationName: 'Royal Palace Catering',
    password: demoPassHash,
    latitude: 28.6139,
    longitude: 77.209,
    isVerified: true,
    createdAt: nowIso,
    updatedAt: nowIso
  };

  const receiverId = nextUserId();
  users[receiverId] = {
    userId: receiverId,
    cognitoSub: `cog_${receiverId}`,
    fullName: 'Hope Community Kitchen',
    email: 'receiver@shaadishare.demo',
    phone: '+91 98222 33445',
    role: 'RECEIVER',
    organizationName: 'Hope NGO',
    password: demoPassHash,
    latitude: 28.625,
    longitude: 77.215,
    maxPickupCapacity: 120,
    foodPreference: 'VEG',
    isVerified: true,
    createdAt: nowIso,
    updatedAt: nowIso
  };

  const volunteerId = nextUserId();
  users[volunteerId] = {
    userId: volunteerId,
    cognitoSub: `cog_${volunteerId}`,
    fullName: 'Rohan Verma',
    email: 'volunteer@shaadishare.demo',
    phone: '+91 98333 44556',
    role: 'VOLUNTEER',
    organizationName: 'City Food Rescue Volunteers',
    password: demoPassHash,
    latitude: 28.63,
    longitude: 77.22,
    maxPickupCapacity: 80,
    isVerified: true,
    createdAt: nowIso,
    updatedAt: nowIso
  };

  const shelterId = nextUserId();
  users[shelterId] = {
    userId: shelterId,
    cognitoSub: `cog_${shelterId}`,
    fullName: 'Aashray Night Shelter',
    email: 'shelter@shaadishare.demo',
    phone: '+91 98444 55667',
    role: 'SHELTER',
    organizationName: 'Aashray Shelter Home',
    password: demoPassHash,
    latitude: 28.64,
    longitude: 77.21,
    maxPickupCapacity: 150,
    isVerified: true,
    createdAt: nowIso,
    updatedAt: nowIso
  };

  shelterSettings[shelterId] = {
    name: 'Aashray Shelter Home',
    location: 'Connaught Place, New Delhi',
    contact: '+91 98444 55667',
    capacity: { daily: '150', weekly: '900' },
    foodPreferences: { veg: true, nonVeg: false, cooked: true }
  };

  const adminId = nextUserId();
  users[adminId] = {
    userId: adminId,
    cognitoSub: `cog_${adminId}`,
    fullName: 'Platform Admin',
    email: 'admin@shaadishare.demo',
    phone: '+91 98000 00001',
    role: 'ADMIN',
    organizationName: 'Shaadi Surplus Operations',
    password: adminPassHash,
    isVerified: true,
    createdAt: nowIso,
    updatedAt: nowIso
  };

  const in6Hours = new Date(now.getTime() + 6 * 60 * 60 * 1000).toISOString();
  const in10Hours = new Date(now.getTime() + 10 * 60 * 60 * 1000).toISOString();
  const in14Hours = new Date(now.getTime() + 14 * 60 * 60 * 1000).toISOString();

  const l1 = nextListingId();
  listings[l1] = {
    listingId: l1,
    donorId,
    donorName: 'Royal Palace Banquet',
    foodName: 'Vegetable Biryani & Paneer Butter Masala',
    foodType: 'VEG',
    servings: 80,
    quantity: '50 plates biryani, 30 portions paneer curry',
    safePickupDeadline: in6Hours,
    storageConditions: 'Hot insulated containers',
    pickupLocation: 'Royal Palace Banquet Hall, MG Road, New Delhi',
    latitude: 28.6139,
    longitude: 77.209,
    description: 'Freshly prepared surplus vegetarian main course from evening reception.',
    status: 'OPEN',
    claimedBy: null,
    createdAt: nowIso,
    updatedAt: nowIso,
    safetyStatus: {
      visualInspection: true,
      temperatureCheck: true,
      packagingCheck: true,
      verifiedAt: nowIso,
      verifiedBy: donorId,
      isVerified: true
    }
  };

  const l2 = nextListingId();
  listings[l2] = {
    listingId: l2,
    donorId,
    donorName: 'Royal Palace Banquet',
    foodName: 'Dal Makhani, Jeera Rice & Tandoori Roti',
    foodType: 'VEG',
    servings: 60,
    quantity: '60 complete meal portions',
    safePickupDeadline: in10Hours,
    storageConditions: 'Sealed food-grade trays, refrigerated',
    pickupLocation: 'Grand Courtyard Lawn, Civil Lines',
    latitude: 28.675,
    longitude: 77.225,
    description: 'Packed vegetarian dinner trays ready for shelter or community distribution.',
    status: 'OPEN',
    claimedBy: null,
    createdAt: nowIso,
    updatedAt: nowIso,
    safetyStatus: {
      visualInspection: true,
      temperatureCheck: true,
      packagingCheck: true,
      verifiedAt: nowIso,
      verifiedBy: donorId,
      isVerified: true
    }
  };

  const l3 = nextListingId();
  listings[l3] = {
    listingId: l3,
    donorId,
    donorName: 'Royal Palace Banquet',
    foodName: 'Chicken Korma & Saffron Pulao',
    foodType: 'NON_VEG',
    servings: 45,
    quantity: '45 sealed boxes',
    safePickupDeadline: in14Hours,
    storageConditions: 'Keep refrigerated below 5°C',
    pickupLocation: 'Heritage Convention Centre, South Extension',
    latitude: 28.568,
    longitude: 77.221,
    description: 'Untouched catering trays from wedding dinner buffet.',
    status: 'OPEN',
    claimedBy: null,
    createdAt: nowIso,
    updatedAt: nowIso,
    safetyStatus: {
      visualInspection: true,
      temperatureCheck: true,
      packagingCheck: true,
      verifiedAt: nowIso,
      verifiedBy: donorId,
      isVerified: true
    }
  };

  addNotification({
    userId: donorId,
    title: 'Welcome to Shaadi Surplus',
    message: 'Your sample listings are live and visible to nearby receivers and shelters.',
    notificationType: 'NEW_MATCH',
    data: { listingId: l1, listingName: listings[l1].foodName, deadline: listings[l1].safePickupDeadline }
  });
}

seedDemoData();

// ---------------------------------------------------------------------------
// Persistence interface parity with dynamodbStore.js.
// Local dev is in-memory, so these are no-ops that return resolved promises.
// ---------------------------------------------------------------------------
async function saveUser(user) { users[user.userId] = user; return user; }
async function saveListing(listing) { listings[listing.listingId] = listing; return listing; }
async function saveClaim(claim) { claims[claim.claimId] = claim; return claim; }
async function saveShelterSettings(userId, settings) { shelterSettings[userId] = settings; return settings; }
async function persistNotification(notification) { notifications[notification.notificationId] = notification; return notification; }

// SNS publish for local dev — delegates to the notification service, which
// falls back to in-app delivery when SNS_TOPIC_ARN is not configured.
async function publishSns(eventType, subject, payload) {
  const { publishToSns } = require('../services/notification-service');
  return publishToSns(eventType, subject, payload);
}
async function deleteUser(table, id) {
  if (table === 'users') delete users[id];
  else if (table === 'listings') delete listings[id];
  else if (table === 'claims') delete claims[id];
  return true;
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
  refreshListing,
  normalizeEventType,
  normalizeCampaignType,
  saveUser,
  saveListing,
  saveClaim,
  saveShelterSettings,
  persistNotification,
  publishSns,
  deleteUser
};
