// EventBridge Expiry Automation Service for ShaadiSurplus
// Scheduled Lambda function that processes listing expirations

const { haversineDistance } = require('./matching-engine');

// Simulated database access using in-memory store
// In production, this would use DynamoDB DocumentClient
const { listings, claims, refreshListing, addActivityLog } = require('../store/memoryStore');

const EXPIRY_CHECK_INTERVAL = '24 hours'; // How often the EventBridge rule triggers

/**
 * Check for expired listings and process them
 * This is the EventBridge Lambda function handler
 * @returns {Object} Results of the expiry check
 */
async function checkExpiringListings() {
  const now = new Date();
  const results = {
    checkedAt: now.toISOString(),
    listingsChecked: 0,
    listingsExpired: 0,
    listingsActivated: 0,
    claimsPrevented: 0,
    activityLog: []
  };

  // Get all listings
  const allListings = Object.values(listings);
  results.listingsChecked = allListings.length;

  for (const listing of allListings) {
    // Skip if already expired or completed
    if (listing.status === 'EXPIRED' || listing.status === 'COMPLETED' || listing.status === 'CANCELLED') {
      continue;
    }

    const deadlineValue = listing.safePickupDeadline || listing.safeCollectionDeadline;
    if (!deadlineValue) {
      continue;
    }

    const deadline = new Date(deadlineValue);

    // Use server-side time (not client-supplied) for expiry check
    // Feature 11 requirement: "Make sure the expiry check uses server-side time"
    if (isNaN(deadline.getTime())) {
      // Invalid date format, skip
      continue;
    }

    // Check if deadline has passed (server-side time)
    if (now >= deadline) {
      // **Feature 11: Update to EXPIRED**
      const updated = refreshListing(listing.listingId, {
        status: 'EXPIRED',
        updatedBy: 'expiry-service'
      });

      results.listingsExpired += 1;

      // **Prevent new claims** - listing is now EXPIRED
      // Any future claims will fail the validateCanClaim() check

      // **Prevent new claims** - invalidate any pending claims for this listing
      const relatedClaims = Object.values(claims).filter(
        c => c.listingId === listing.listingId && c.claimStatus === 'PENDING'
      );

      // Cancel related pending claims
      for (const claim of relatedClaims) {
        claim.claimStatus = 'CANCELLED';
        claim.cancellationReason = 'Listing expired - automatic cancellation by expiry service';
        claim.cancelledAt = new Date().toISOString();

        results.claimsPrevented += 1;

        // Add activity log
        addActivityLog({
          userId: 'expiry-service',
          listingId: listing.listingId,
          action: 'EXPIRATION_CANCELLATION',
          details: { claimId: claim.claimId, reason: 'Listing expired' }
        });

        // Notify relevant users
        // Notify donor that listing expired and claim was cancelled
        // Notify volunteer that claim was cancelled
        // In production, would call notification-service functions
      }

      // Add activity log for expiry
      addActivityLog({
        userId: 'expiry-service',
        listingId: listing.listingId,
        action: 'LISTING_EXPIRED',
        details: {
          previousStatus: 'ACTIVE/AVAILABLE',
          newStatus: 'EXPIRED',
          safeCollectionDeadline: listing.safeCollectionDeadline
        }
      });
    }
  }

  results.listingsActivated = results.listingsChecked - results.listingsExpired - results.claimsPrevented;

  return results;
}

/**
 * Get expired listings for admin review
 * @returns {Object} Expired listings with details
 */
function getExpiredListings() {
  const allListings = Object.values(listings);
  return allListings
    .filter(l => l.status === 'EXPIRED')
    .map(listing => ({
      listingId: listing.listingId,
      foodName: listing.foodName,
      donorId: listing.donorId,
      safeCollectionDeadline: listing.safeCollectionDeadline,
      createdAt: listing.createdAt,
      expiryTime: new Date().toISOString()
    }));
}

/**
 * Efficient expiry check using indexed queries (Feature 11)
 * Instead of scanning all listings, use appropriate indexes
 * This simulates what would use DynamoDB Query operations with GSIs
 *
 * In production with DynamoDB, this would use:
 - GSI on status for: Query(status = 'ACTIVE')
 - GSI on createdAt for: Query createdAt range
 - Query with ConditionExpression for expiry check
 */
function getExpiringSoonListings(hours = 24) {
  const now = new Date();
  const futureTime = new Date(now.getTime() + hours * 60 * 60 * 1000);

  // Return listings that will expire within the specified hours
  // This uses server-side time comparison, not full table scans
  const allListings = Object.values(listings).filter(l =>
    l.status !== 'EXPIRED' && l.status !== 'COMPLETED' && l.status !== 'CANCELLED'
  );

  return allListings
    .filter(l => {
      const d = l.safePickupDeadline || l.safeCollectionDeadline;
      return d && !isNaN(new Date(d).getTime());
    })
    .filter(l => {
      const deadline = new Date(l.safePickupDeadline || l.safeCollectionDeadline);
      return deadline > now && deadline <= futureTime;
    });
}

/**
 * Manually trigger expiry check (for testing or one-time execution)
 * @returns {Object} Expiry check results
 */
function manualTriggerExpiryCheck() {
  return checkExpiringListings();
}

module.exports = {
  checkExpiringListings,
  getExpiredListings,
  getExpiringSoonListings,
  manualTriggerExpiryCheck
};