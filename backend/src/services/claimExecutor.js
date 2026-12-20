const {
  claims,
  nextClaimId,
  addNotification,
  validateCanClaim
} = require('../store/memoryStore');

const GRACE_PERIOD_MINUTES = parseInt(process.env.GRACE_PERIOD_MINUTES, 10) || 120;

function executeClaim(listing, user) {
  if (!listing) {
    return { status: 404, body: { success: false, error: 'Listing not found' } };
  }

  const claimValidation = validateCanClaim(listing.listingId);
  if (!claimValidation.valid) {
    return {
      status: 409,
      body: {
        success: false,
        error: claimValidation.error,
        ...(claimValidation.existingClaimant && { existingClaimant: claimValidation.existingClaimant })
      }
    };
  }

  if (listing.status !== 'OPEN' && listing.status !== 'AVAILABLE') {
    return {
      status: 400,
      body: { success: false, error: `Listing is ${listing.status.toLowerCase()} and cannot be claimed` }
    };
  }

  const deadline = new Date(listing.safePickupDeadline);
  const now = new Date();
  const graceDeadline = new Date(deadline.getTime() + GRACE_PERIOD_MINUTES * 60 * 1000);

  if (!Number.isNaN(deadline.getTime()) && now > graceDeadline) {
    listing.status = 'EXPIRED';
    listing.updatedAt = now.toISOString();
    return {
      status: 400,
      body: { success: false, error: 'Listing has expired - safe pickup deadline and grace period have passed' }
    };
  }

  const claimId = nextClaimId();
  const nowIso = now.toISOString();

  listing.status = 'CLAIMED';
  listing.claimedBy = user.userId;
  listing.claimedAt = nowIso;
  listing.updatedAt = nowIso;

  const claim = {
    claimId,
    listingId: listing.listingId,
    donorId: listing.donorId,
    receiverId: user.userId,
    claimStatus: 'PENDING',
    claimedAt: nowIso,
    createdAt: nowIso,
    confirmedAt: null,
    completedAt: null,
    cancellationReason: null
  };

  claims[claimId] = claim;

  addNotification({
    userId: listing.donorId,
    title: 'New Claim on Your Listing',
    message: `A recipient has claimed your "${listing.foodName}" listing. Confirm pickup to proceed.`,
    notificationType: 'NEW_CLAIM',
    data: {
      listingId: listing.listingId,
      listingName: listing.foodName,
      deadline: listing.safePickupDeadline
    }
  });

  addNotification({
    userId: user.userId,
    title: 'Claim Successful',
    message: `You have successfully claimed "${listing.foodName}". Contact the donor to arrange pickup.`,
    notificationType: 'CLAIM_SUCCESS',
    data: {
      listingId: listing.listingId,
      listingName: listing.foodName,
      deadline: listing.safePickupDeadline
    }
  });

  return {
    status: 200,
    body: {
      success: true,
      claimId,
      claim,
      listingId: listing.listingId,
      status: 'CLAIMED',
      message: 'Claim successful! You can now coordinate pickup with the donor.'
    }
  };
}

module.exports = { executeClaim };
