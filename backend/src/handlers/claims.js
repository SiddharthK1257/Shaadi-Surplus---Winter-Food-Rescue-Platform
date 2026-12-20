const express = require('express');
const router = express.Router();
const { authenticateToken } = require('../middleware/auth');
const matchingEngine = require('../services/matching-engine');
const { executeClaim } = require('../services/claimExecutor');
const { listings, claims, addNotification, saveClaim, saveListing, publishSns } = require('../store/memoryStore');

function enrichClaim(claim) {
  const listing = listings[claim.listingId];
  return {
    ...claim,
    listing: listing || null,
    listingName: listing ? listing.foodName : 'Unknown Listing',
    foodType: listing ? listing.foodType : undefined,
    servings: listing ? listing.servings : undefined,
    safePickupDeadline: listing ? listing.safePickupDeadline : undefined
  };
}

// Volunteer dashboard endpoints (defined before parameterized /:id routes)
router.get('/volunteer/available', authenticateToken, (req, res) => {
  const available = Object.values(listings).filter(
    l => l.status === 'OPEN' || l.status === 'AVAILABLE'
  );
  res.json({ success: true, available });
});

router.get('/volunteer/active', authenticateToken, (req, res) => {
  const active = Object.values(claims)
    .filter(c => c.receiverId === req.user.userId && (c.claimStatus === 'PENDING' || c.claimStatus === 'CONFIRMED'))
    .map(enrichClaim);
  res.json({ success: true, active });
});

router.get('/volunteer/completed', authenticateToken, (req, res) => {
  const completed = Object.values(claims)
    .filter(c => c.receiverId === req.user.userId && c.claimStatus === 'COMPLETED')
    .map(enrichClaim);
  res.json({ success: true, completed });
});

router.get('/volunteer/collections', authenticateToken, (req, res) => {
  const collections = Object.values(claims)
    .filter(c => c.receiverId === req.user.userId && (c.claimStatus === 'CONFIRMED' || c.claimStatus === 'COMPLETED'))
    .map(enrichClaim);
  res.json({ success: true, collections });
});

// Receiver my-claims alias
router.get('/my-claims', authenticateToken, (req, res) => {
  const userClaims = Object.values(claims)
    .filter(c => c.receiverId === req.user.userId)
    .map(enrichClaim);
  res.json({ success: true, claims: userClaims });
});

// Get claims for current user
router.get('/', authenticateToken, (req, res) => {
  try {
    const allClaims = Object.values(claims);
    let userClaims;
    if (req.user.role === 'ADMIN') {
      userClaims = allClaims;
    } else if (req.user.role === 'DONOR') {
      userClaims = allClaims.filter(c => c.donorId === req.user.userId);
    } else {
      userClaims = allClaims.filter(c => c.receiverId === req.user.userId);
    }

    res.json({
      success: true,
      claims: userClaims.map(enrichClaim)
    });
  } catch (error) {
    console.error('Get claims error:', error);
    res.status(500).json({ error: 'Failed to fetch claims' });
  }
});

// Create a claim by listingId in body
router.post('/', authenticateToken, (req, res) => {
  try {
    const { listingId } = req.body;
    if (!listingId) {
      return res.status(400).json({ success: false, error: 'listingId is required' });
    }
    const result = executeClaim(listings[listingId], req.user);
    res.status(result.status).json(result.body);
  } catch (error) {
    console.error('Create claim error:', error);
    res.status(500).json({ error: 'Failed to create claim' });
  }
});

// Find matching OPEN listings for a receiver
router.post('/matches', authenticateToken, (req, res) => {
  try {
    const {
      veg,
      maxDistance,
      receiverRadiusKm = 50,
      preferredMode = 'driving',
      latitude,
      longitude
    } = req.body || {};

    const maxDist = maxDistance !== undefined && maxDistance !== ''
      ? Number(maxDistance)
      : Number(receiverRadiusKm) || 50;

    let openListings = Object.values(listings).filter(
      l => l.status === 'OPEN' || l.status === 'AVAILABLE'
    );

    if (veg === 'VEG' || veg === 'NON_VEG' || veg === 'MIXED') {
      openListings = openListings.filter(l => l.foodType === veg);
    }

    const matched = openListings.map(listing => {
      let distance = null;
      let travelTime = null;
      if (
        latitude !== undefined && longitude !== undefined &&
        listing.latitude !== undefined && listing.longitude !== undefined
      ) {
        distance = matchingEngine.calculateDistance(
          Number(latitude), Number(longitude),
          Number(listing.latitude), Number(listing.longitude)
        );
        travelTime = matchingEngine.estimateTravelTime(distance, preferredMode);
      }

      return {
        ...listing,
        distance: distance !== null && Number.isFinite(distance) ? Math.round(distance * 10) / 10 : 'N/A',
        travelTime: travelTime !== null ? travelTime : 'N/A'
      };
    }).filter(listing => {
      if (typeof listing.distance === 'number') {
        return listing.distance <= maxDist;
      }
      return true;
    });

    res.json({
      success: true,
      receivers: matched,
      listings: matched
    });
  } catch (error) {
    console.error('Get claim matches error:', error);
    res.status(500).json({ error: 'Failed to fetch matching listings' });
  }
});

// Create a claim by listingId in URL param (used by apiService)
router.post('/:id', authenticateToken, (req, res) => {
  try {
    const result = executeClaim(listings[req.params.id], req.user);
    res.status(result.status).json(result.body);
  } catch (error) {
    console.error('Create claim error:', error);
    res.status(500).json({ error: 'Failed to create claim' });
  }
});

function handleConfirmClaim(req, res) {
  const claim = claims[req.params.id];
  if (!claim) {
    return res.status(404).json({ error: 'Claim not found' });
  }
  const canConfirm =
    claim.donorId === req.user.userId ||
    claim.receiverId === req.user.userId ||
    req.user.role === 'ADMIN';
  if (!canConfirm) {
    return res.status(403).json({ error: 'Not authorized to confirm this claim' });
  }
  if (claim.claimStatus !== 'PENDING') {
    return res.status(400).json({ error: 'Claim is not in pending status' });
  }

  const now = new Date().toISOString();
  claim.claimStatus = 'CONFIRMED';
  claim.confirmedAt = now;
  saveClaim(claim);

  addNotification({
    userId: claim.receiverId,
    title: 'Pickup Confirmed',
    message: 'Pickup has been confirmed for your claimed food.',
    notificationType: 'PICKUP_CONFIRMED',
    data: { listingId: claim.listingId }
  });

  publishSns('PICKUP_CONFIRMED', 'Pickup confirmed', { claimId: claim.claimId, listingId: claim.listingId }).catch(() => {});

  res.json({ success: true, claim: enrichClaim(claim) });
}

function handleCompleteClaim(req, res) {
  const claim = claims[req.params.id];
  if (!claim) {
    return res.status(404).json({ error: 'Claim not found' });
  }
  if (claim.receiverId !== req.user.userId && req.user.role !== 'ADMIN') {
    return res.status(403).json({ error: 'Not authorized to complete this claim' });
  }
  if (claim.claimStatus === 'COMPLETED' || claim.claimStatus === 'CANCELLED') {
    return res.status(400).json({ error: 'Claim cannot be completed in its current status' });
  }

  const now = new Date().toISOString();
  claim.claimStatus = 'COMPLETED';
  claim.completedAt = now;
  saveClaim(claim);

  const listing = listings[claim.listingId];
  if (listing) {
    listing.status = 'COMPLETED';
    listing.updatedAt = now;
    saveListing(listing);
  }

  addNotification({
    userId: claim.donorId,
    title: 'Donation Completed',
    message: `Your food donation "${listing ? listing.foodName : 'listing'}" was delivered!`,
    notificationType: 'DONATION_COMPLETED',
    data: { listingId: claim.listingId }
  });

  publishSns('DONATION_COMPLETED', 'Donation completed', {
    claimId: claim.claimId,
    listingId: claim.listingId,
    servings: listing ? listing.servings : undefined
  }).catch(() => {});

  res.json({ success: true, claim: enrichClaim(claim) });
}

function handleCancelClaim(req, res) {
  const claim = claims[req.params.id];
  if (!claim) {
    return res.status(404).json({ error: 'Claim not found' });
  }
  if (claim.receiverId !== req.user.userId && req.user.role !== 'ADMIN') {
    return res.status(403).json({ error: 'Not authorized to cancel this claim' });
  }
  if (claim.claimStatus === 'COMPLETED' || claim.claimStatus === 'CANCELLED') {
    return res.status(400).json({ error: 'Claim cannot be cancelled in its current status' });
  }

  const now = new Date().toISOString();
  claim.claimStatus = 'CANCELLED';
  claim.cancellationReason = req.body?.reason || 'cancelledByReceiver';
  saveClaim(claim);

  const listing = listings[claim.listingId];
  if (listing) {
    listing.status = 'OPEN';
    listing.claimedBy = null;
    listing.updatedAt = now;
    saveListing(listing);
  }

  publishSns('CLAIM_CANCELLED', 'Claim cancelled', { claimId: claim.claimId, listingId: claim.listingId }).catch(() => {});

  res.json({ success: true, claim: enrichClaim(claim) });
}

router.patch('/:id/confirm', authenticateToken, handleConfirmClaim);
router.post('/:id/confirm', authenticateToken, handleConfirmClaim);
router.patch('/:id/complete', authenticateToken, handleCompleteClaim);
router.post('/:id/complete', authenticateToken, handleCompleteClaim);
router.patch('/:id/cancel', authenticateToken, handleCancelClaim);
router.post('/:id/cancel', authenticateToken, handleCancelClaim);

module.exports = router;
