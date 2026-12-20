/**
 * EventBridge scheduled Lambda: expires listings whose safe pickup deadline
 * has passed, cancels their pending claims, and notifies affected users.
 *
 * Rewritten for DynamoDB (the original worked on the in-memory store).
 * Keeps the same observable behaviour as services/expiry-service.js.
 */

const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const {
  DynamoDBDocumentClient,
  ScanCommand,
  QueryCommand,
  UpdateCommand,
  PutCommand,
} = require('@aws-sdk/lib-dynamodb');

const REGION = process.env.AWS_REGION_NAME || process.env.AWS_REGION || 'ap-southeast-2';
const doc = DynamoDBDocumentClient.from(new DynamoDBClient({ region: REGION }), {
  marshallOptions: { removeUndefinedValues: true },
});

const LISTINGS_TABLE = process.env.LISTINGS_TABLE || 'shaadi-listings';
const CLAIMS_TABLE = process.env.CLAIMS_TABLE || 'shaadi-claims';
const NOTIFICATIONS_TABLE = process.env.NOTIFICATIONS_TABLE || 'shaadi-notifications';
const SNS_TOPIC_ARN = process.env.SNS_TOPIC_ARN;

exports.handler = async () => {
  const now = new Date();
  const results = {
    checkedAt: now.toISOString(),
    listingsChecked: 0,
    listingsExpired: 0,
    claimsPrevented: 0,
    errors: 0,
  };

  // Query only live listings via the status GSI (no full-table scan)
  const statuses = ['OPEN', 'AVAILABLE', 'CLAIMED', 'PENDING_REVIEW'];
  let liveListings = [];
  for (const status of statuses) {
    try {
      const r = await doc.send(new QueryCommand({
        TableName: LISTINGS_TABLE,
        IndexName: 'status-createdAt-index',
        KeyConditionExpression: '#st = :s',
        ExpressionAttributeNames: { '#st': 'status' },
        ExpressionAttributeValues: { ':s': status },
      }));
      liveListings = liveListings.concat(r.Items || []);
    } catch (err) {
      // GSI may not exist in some environments — fall back to scan
      console.error('GSI query failed, falling back to scan:', err.message);
      const r = await doc.send(new ScanCommand({ TableName: LISTINGS_TABLE }));
      liveListings = r.Items || [];
      break;
    }
  }
  results.listingsChecked = liveListings.length;

  for (const listing of liveListings) {
    const deadlineValue = listing.safePickupDeadline || listing.safeCollectionDeadline;
    if (!deadlineValue) continue;

    const deadline = new Date(deadlineValue);
    if (Number.isNaN(deadline.getTime())) continue;
    // Server-side time only — never trust client clocks
    if (now < deadline) continue;

    try {
      // Conditional transition: only expire if still in a live status
      await doc.send(new UpdateCommand({
        TableName: LISTINGS_TABLE,
        Key: { listingId: listing.listingId },
        ConditionExpression: '#st IN (:open, :available, :claimed, :pendingReview)',
        UpdateExpression: 'SET #st = :expired, updatedAt = :now',
        ExpressionAttributeNames: { '#st': 'status' },
        ExpressionAttributeValues: {
          ':open': 'OPEN', ':available': 'AVAILABLE', ':claimed': 'CLAIMED',
          ':pendingReview': 'PENDING_REVIEW', ':expired': 'EXPIRED', ':now': now.toISOString(),
        },
      }));
      results.listingsExpired += 1;
    } catch (err) {
      if (err.name === 'ConditionalCheckFailedException') continue; // raced with another writer
      console.error('Expiry update failed for', listing.listingId, err);
      results.errors += 1;
      continue;
    }

    // Cancel pending claims for this listing
    try {
      const claimQuery = await doc.send(new QueryCommand({
        TableName: CLAIMS_TABLE,
        IndexName: 'listingId-index',
        KeyConditionExpression: 'listingId = :lid',
        ExpressionAttributeValues: { ':lid': listing.listingId },
      }));
      for (const claim of claimQuery.Items || []) {
        if (claim.claimStatus !== 'PENDING') continue;
        await doc.send(new UpdateCommand({
          TableName: CLAIMS_TABLE,
          Key: { claimId: claim.claimId },
          ConditionExpression: '#cs = :pending',
          UpdateExpression: 'SET #cs = :cancelled, cancellationReason = :reason, cancelledAt = :now',
          ExpressionAttributeNames: { '#cs': 'claimStatus' },
          ExpressionAttributeValues: {
            ':pending': 'PENDING', ':cancelled': 'CANCELLED',
            ':reason': 'Listing expired - automatic cancellation by expiry service',
            ':now': now.toISOString(),
          },
        }));
        results.claimsPrevented += 1;

        await notify(claim.receiverId, 'Claim Cancelled',
          `The listing "${listing.foodName}" you claimed has expired and the claim was cancelled.`,
          'LISTING_EXPIRED', { listingId: listing.listingId });
      }
    } catch (err) {
      console.error('Claim cancellation failed for', listing.listingId, err);
      results.errors += 1;
    }

    await notify(listing.donorId, 'Listing Expired',
      `Your food listing "${listing.foodName}" has expired and is no longer available for claims.`,
      'LISTING_EXPIRED', { listingId: listing.listingId });

    await publishSns('LISTING_EXPIRED', `Listing expired: ${listing.foodName}`, {
      listingId: listing.listingId,
      foodName: listing.foodName,
      donorId: listing.donorId,
    });
  }

  console.log('Expiry run complete:', JSON.stringify(results));
  return results;
};

async function notify(userId, title, message, notificationType, data) {
  if (!userId) return;
  const notificationId = `notif_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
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
    createdAt: new Date().toISOString(),
    expiresAt: Math.floor(Date.now() / 1000) + 90 * 24 * 60 * 60,
  };
  await doc.send(new PutCommand({ TableName: NOTIFICATIONS_TABLE, Item: item }));
}

async function publishSns(eventType, subject, payload) {
  if (!SNS_TOPIC_ARN) return;
  const { SNSClient, PublishCommand } = require('@aws-sdk/client-sns');
  const sns = new SNSClient({ region: REGION });
  try {
    await sns.send(new PublishCommand({
      TopicArn: SNS_TOPIC_ARN,
      Subject: subject.slice(0, 99),
      Message: JSON.stringify({ eventType, subject, payload, timestamp: new Date().toISOString() }),
    }));
  } catch (err) {
    console.error('SNS publish failed:', err.message);
  }
}
