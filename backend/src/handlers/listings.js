const express = require('express');
const router = express.Router();
const { authenticateToken, optionalAuth } = require('../middleware/auth');
const { users, listings, nextListingId, addNotification, normalizeCampaignType, saveListing, deleteFromTable, publishSns } = require('../store/memoryStore');
const { extractFoodDetails, extractFoodDetailsDemo } = require('../services/bedrock-ai');
const { findSuitableReceivers } = require('../services/matching-engine');
const { isVerificationComplete } = require('../services/food-safety-service');
const { executeClaim } = require('../services/claimExecutor');

const GRACE_PERIOD_MINUTES = parseInt(process.env.GRACE_PERIOD_MINUTES, 10) || 120;

// Winter event types for filtering and impact calculations
const WINTER_EVENT_TYPES = new Set([
  'Wedding', 'Christmas', 'New Year', 'Lohri', 'Makar Sankranti', 'Community Feast'
]);

/**
 * Public summary statistics for Landing Page
 * Can filter by campaign type to get winter impact stats
 */
router.get('/stats', (req, res) => {
  const allListings = Object.values(listings);
  const campaignFilter = req.query.campaign; // e.g. "Winter Food Rescue 2026"

  // Filter listings by campaign if specified
  let filteredListings = allListings;
  if (campaignFilter) {
    const normalizedCampaign = normalizeCampaignType(campaignFilter);
    filteredListings = allListings.filter(l => l.campaignType === normalizedCampaign);
  }

  const openListings = filteredListings.filter(l => l.status === 'OPEN' || l.status === 'AVAILABLE').length;
  const completedListings = filteredListings.filter(l => l.status === 'COMPLETED').length;
  const totalServings = filteredListings.reduce((sum, l) => sum + (Number(l.servings) || 0), 0);

  // Calculate winter campaign impact (only from completed rescues)
  const winterEventListings = filteredListings.filter(l => WINTER_EVENT_TYPES.has(l.eventType));
  const completedWinterListings = winterEventListings.filter(l => l.status === 'COMPLETED');

  // Count unique NGOs reached from completed listings
  const ngosReached = new Set();
  completedWinterListings.forEach(listing => {
    // NGOs are identified by their userId who claimed the listing
    if (listing.claimedBy) {
      ngosReached.add(listing.claimedBy);
    }
  });

  // Count events supported (unique winter event types that were completed)
  const eventsSupported = new Set();
  completedWinterListings.forEach(listing => {
    eventsSupported.add(listing.eventType);
  });

  // Meals rescued = total servings from completed winter rescues
  const mealsRescued = completedWinterListings.reduce((sum, l) => sum + (Number(l.servings) || 0), 0);

  // Kilograms of food saved - estimate based on servings (rough average ~0.5 kg per serving)
  const kgFoodSaved = Math.round(mealsRescued * 0.5);

  res.json({
    success: true,
    stats: {
      totalListings: allListings.length,
      openListings,
      completedListings,
      totalServings
    },
    winterImpact: {
      mealsRescued,
      kgFoodSaved,
      eventsSupported: eventsSupported.size,
      ngosReached: ngosReached.size,
      activeListings: openListings
    }
  });
});

/**
 * AI-powered food extraction from natural language
 */
router.post('/ai-extract', authenticateToken, async (req, res) => {
  try {
    const { rawInput } = req.body;

    if (!rawInput || !rawInput.trim()) {
      return res.status(400).json({ success: false, error: 'rawInput is required' });
    }

    try {
      const extracted = await extractFoodDetails(rawInput);
      if (extracted.success) {
        return res.json({
          success: true,
          ...extracted
        });
      }
    } catch (bedrockError) {
      console.error('Bedrock extraction failed, falling back to demo:', bedrockError.message);
    }

    const extracted = extractFoodDetailsDemo(rawInput);
    return res.json({
      success: true,
      ...extracted,
      usedBedrock: false,
      fallback: true,
      message: 'Using demo extraction (Bedrock AI unavailable)'
    });
  } catch (error) {
    console.error('AI extraction error:', error);
    res.status(500).json({ success: false, error: 'AI extraction failed' });
  }
});

/**
 * Create a new food listing
 * Requires mandatory food-safety verification
 */
router.post('/', authenticateToken, async (req, res) => {
  try {
    const {
      foodName,
      foodType,
      servings,
      quantity,
      safePickupDeadline,
      storageConditions,
      pickupLocation,
      latitude,
      longitude,
      description,
      rawInput,
      safetyVerification,
      eventType,
      campaignType,
      preparationDateTime,
      pickupUrgency
    } = req.body;

    if (!foodName || !foodType || servings === undefined || servings === '' || !safePickupDeadline) {
      return res.status(400).json({ error: 'Missing required fields: foodName, foodType, servings, safePickupDeadline' });
    }

    const parsedServings = parseInt(servings, 10);
    if (Number.isNaN(parsedServings) || parsedServings < 1) {
      return res.status(400).json({ error: 'servings must be a positive integer' });
    }

    if (safetyVerification) {
      const verificationResult = isVerificationComplete(safetyVerification);
      if (!verificationResult.complete) {
        return res.status(400).json({
          error: 'Food safety verification incomplete',
          details: verificationResult.message,
          missingChecks: verificationResult.requiresAdditionalChecks
        });
      }
    } else if (rawInput) {
      return res.status(400).json({
        error: 'Food safety verification required',
        message: 'Donor must manually verify all three safety checks (visual inspection, temperature, packaging) before publishing.',
        requiresManualVerification: true
      });
    } else {
      return res.status(400).json({
        error: 'Food safety verification required',
        message: 'Donor must manually verify all three safety checks (visual inspection, temperature, packaging) before publishing.',
        requiresManualVerification: true
      });
    }

    const listingId = nextListingId();
    const now = new Date().toISOString();
    const donor = users[req.user.userId];

    const normalizedEventType = eventType || 'Other';
    const normalizedCampaignType = normalizeCampaignType(campaignType || 'General Donation');

    const listing = {
      listingId,
      donorId: req.user.userId,
      donorName: donor ? donor.fullName : 'Unknown',
      foodName,
      foodType,
      servings: parsedServings,
      quantity: quantity || `${parsedServings} servings`,
      safePickupDeadline,
      storageConditions: storageConditions || '',
      pickupLocation: pickupLocation || 'Not specified',
      latitude: latitude !== undefined && latitude !== '' ? Number(latitude) : undefined,
      longitude: longitude !== undefined && longitude !== '' ? Number(longitude) : undefined,
      description: description || '',
      status: 'OPEN',
      claimedBy: null,
      createdAt: now,
      updatedAt: now,
      // Winter campaign fields
      eventType: normalizedEventType,
      campaignType: normalizedCampaignType,
      preparationDateTime: preparationDateTime || null,
      pickupUrgency: pickupUrgency || 'Low',
      // Safety status
      safetyStatus: {
        visualInspection: Boolean(safetyVerification.visualInspection),
        temperatureCheck: Boolean(safetyVerification.temperatureCheck),
        packagingCheck: Boolean(safetyVerification.packagingCheck),
        verifiedAt: safetyVerification.verifiedAt || now,
        verifiedBy: safetyVerification.verifiedBy || req.user.userId,
        isVerified: isVerificationComplete(safetyVerification).complete
      }
    };

    listings[listingId] = listing;
    saveListing(listing).catch((err) => console.error('Listing persist failed:', err.message));

    addNotification({
      userId: req.user.userId,
      title: 'Listing Created',
      message: `Your listing "${listing.foodName}" is now open for receivers.`,
      notificationType: 'NEW_MATCH',
      data: { listingId, listingName: listing.foodName, deadline: listing.safePickupDeadline }
    });

    // Notify receivers via SNS topic (best-effort)
    publishSns('NEW_LISTING', `New food available: ${listing.foodName}`, {
      listingId,
      foodName: listing.foodName,
      foodType: listing.foodType,
      servings: listing.servings,
      pickupLocation: listing.pickupLocation,
      safePickupDeadline: listing.safePickupDeadline
    }).catch(() => {});

    res.status(201).json({
      success: true,
      listing
    });
  } catch (error) {
    console.error('Create listing error:', error);
    res.status(500).json({ error: 'Failed to create listing' });
  }
});

/**
 * Get listings (public OPEN listings for ExploreFood, or scoped for authenticated donors/admins)
 */
router.get('/', optionalAuth, (req, res) => {
  try {
    const allListings = Object.values(listings);
    const scope = req.query.scope;
    const eventTypeFilter = req.query.eventType; // e.g. Wedding, Christmas
    const campaignTypeFilter = req.query.campaignType; // e.g. Winter Food Rescue 2026
    let result;

    if (!req.user) {
      result = allListings.filter(l => l.status === 'OPEN' || l.status === 'AVAILABLE');
    } else if (scope === 'mine' || (req.user.role === 'DONOR' && scope !== 'public')) {
      result = allListings.filter(l => l.donorId === req.user.userId);
    } else if (req.user.role === 'ADMIN') {
      result = allListings;
    } else {
      result = allListings.filter(
        l => l.status === 'OPEN' || l.status === 'AVAILABLE' || l.claimedBy === req.user.userId
      );
    }

    // Apply event type filter (only for public/open listings)
    if (eventTypeFilter) {
      const normalizedEvent = eventTypeFilter;
      result = result.filter(l => l.eventType === normalizedEvent);
    }

    // Apply campaign type filter
    if (campaignTypeFilter) {
      const normalizedCampaign = normalizeCampaignType(campaignTypeFilter);
      result = result.filter(l => l.campaignType === normalizedCampaign);
    }

    res.json({
      success: true,
      listings: result
    });
  } catch (error) {
    console.error('Get listings error:', error);
    res.status(500).json({ error: 'Failed to fetch listings' });
  }
});

/**
 * Get a single listing by ID (OPEN listings visible publicly)
 */
router.get('/:id', optionalAuth, (req, res) => {
  try {
    const listing = listings[req.params.id];

    if (!listing) {
      return res.status(404).json({ error: 'Listing not found' });
    }

    const isOpen = listing.status === 'OPEN' || listing.status === 'AVAILABLE';
    const isOwner = req.user && listing.donorId === req.user.userId;
    const isClaimant = req.user && listing.claimedBy === req.user.userId;
    const isAdmin = req.user && req.user.role === 'ADMIN';
    const isRecipient = req.user && ['RECEIVER', 'VOLUNTEER', 'SHELTER', 'NGO'].includes(req.user.role);

    if (!isOpen && !isOwner && !isClaimant && !isAdmin && !isRecipient) {
      return res.status(403).json({ error: 'Not authorized to view this listing' });
    }

    res.json({
      success: true,
      listing,
      safetyStatus: listing.safetyStatus || null
    });
  } catch (error) {
    console.error('Get listing error:', error);
    res.status(500).json({ error: 'Failed to fetch listing' });
  }
});

/**
 * PATCH - Update listing (donor or admin only)
 */
router.patch('/:id', authenticateToken, (req, res) => {
  try {
    const listing = listings[req.params.id];

    if (!listing) {
      return res.status(404).json({ error: 'Listing not found' });
    }

    if (listing.donorId !== req.user.userId && req.user.role !== 'ADMIN') {
      return res.status(403).json({ error: 'Not authorized to modify this listing' });
    }

    const allowedFields = [
      'foodName',
      'foodType',
      'servings',
      'quantity',
      'safePickupDeadline',
      'storageConditions',
      'pickupLocation',
      'description',
      'status',
      'eventType',
      'campaignType',
      'preparationDateTime',
      'pickupUrgency'
    ];

    allowedFields.forEach(key => {
      if (req.body[key] !== undefined) {
        listing[key] = req.body[key];
      }
    });

    if (req.body.safetyStatus) {
      listing.safetyStatus = {
        ...listing.safetyStatus,
        ...req.body.safetyStatus
      };
      const verificationResult = isVerificationComplete(listing.safetyStatus);
      listing.safetyStatus.isVerified = verificationResult.complete;
    }

    listing.updatedAt = new Date().toISOString();
    saveListing(listing).catch((err) => console.error('Listing persist failed:', err.message));

    res.json({
      success: true,
      listing
    });
  } catch (error) {
    console.error('Update listing error:', error);
    res.status(500).json({ error: 'Failed to update listing' });
  }
});

/**
 * DELETE - Delete listing (donor or admin only)
 */
router.delete('/:id', authenticateToken, (req, res) => {
  try {
    const listing = listings[req.params.id];

    if (!listing) {
      return res.status(404).json({ error: 'Listing not found' });
    }

    if (listing.donorId !== req.user.userId && req.user.role !== 'ADMIN') {
      return res.status(403).json({ error: 'Not authorized to delete this listing' });
    }

    delete listings[req.params.id];
    deleteFromTable('listings', req.params.id).catch((err) => console.error('Listing delete failed:', err.message));

    res.json({
      success: true,
      message: 'Listing deleted successfully'
    });
  } catch (error) {
    console.error('Delete listing error:', error);
    res.status(500).json({ error: 'Failed to delete listing' });
  }
});

/**
 * Claim a listing
 */
router.post('/:id/claim', authenticateToken, (req, res) => {
  try {
    const result = executeClaim(listings[req.params.id], req.user);
    res.status(result.status).json(result.body);
  } catch (error) {
    console.error('Claim listing error:', error);
    res.status(500).json({ error: 'Failed to claim listing' });
  }
});

function buildMatchesForListing(listing, options = {}) {
  const registeredReceivers = Object.values(users).filter(u =>
    ['RECEIVER', 'SHELTER', 'NGO', 'VOLUNTEER'].includes(u.role)
  );
  const receiverPool = registeredReceivers.length > 0 ? registeredReceivers : [
    {
      userId: 'receiver_1',
      fullName: 'Shelter A',
      latitude: 28.7041,
      longitude: 77.1025,
      isVerified: true,
      maxPickupCapacity: 50
    },
    {
      userId: 'receiver_2',
      fullName: 'NGO B',
      latitude: 28.7141,
      longitude: 77.1125,
      isVerified: true,
      maxPickupCapacity: 30
    }
  ];

  return findSuitableReceivers(listing, receiverPool, {
    receiverRadiusKm: options.receiverRadiusKm || 50,
    preferredMode: options.preferredMode || 'driving',
    requireVerification: false
  });
}

/**
 * Get matching receivers for a listing (GET and POST)
 */
router.get('/:id/matches', optionalAuth, (req, res) => {
  try {
    const listing = listings[req.params.id];
    if (!listing) {
      return res.status(404).json({ error: 'Listing not found' });
    }
    const result = buildMatchesForListing(listing);
    res.json({ success: true, ...result });
  } catch (error) {
    console.error('Get matches error:', error);
    res.status(500).json({ error: 'Failed to get matches' });
  }
});

router.post('/:id/matches', optionalAuth, (req, res) => {
  try {
    const listing = listings[req.params.id];
    if (!listing) {
      return res.status(404).json({ error: 'Listing not found' });
    }
    const result = buildMatchesForListing(listing, req.body || {});
    res.json({ success: true, ...result });
  } catch (error) {
    console.error('Get matches error:', error);
    res.status(500).json({ error: 'Failed to get matches' });
  }
});

/**
 * Update listing status
 */
router.patch('/:id/status', authenticateToken, (req, res) => {
  try {
    const listing = listings[req.params.id];

    if (!listing) {
      return res.status(404).json({ error: 'Listing not found' });
    }

    if (listing.donorId !== req.user.userId && req.user.role !== 'ADMIN') {
      return res.status(403).json({ error: 'Not authorized to update this listing' });
    }

    const { status } = req.body;

    if (status === 'EXPIRED') {
      const deadline = new Date(listing.safePickupDeadline);
      const now = new Date();
      const graceDeadline = new Date(deadline.getTime() + GRACE_PERIOD_MINUTES * 60 * 1000);

      if (req.user.role === 'ADMIN' || (!Number.isNaN(deadline.getTime()) && now >= graceDeadline)) {
        listing.status = 'EXPIRED';
        listing.updatedAt = now.toISOString();
        saveListing(listing).catch((err) => console.error('Listing persist failed:', err.message));
        res.json({
          success: true,
          listing,
          message: 'Listing marked as EXPIRED'
        });
      } else {
        res.status(400).json({
          error: 'Cannot mark as expired yet - grace period has not passed'
        });
      }
    } else if (status === 'OPEN' || status === 'COMPLETED') {
      listing.status = status;
      listing.updatedAt = new Date().toISOString();
      saveListing(listing).catch((err) => console.error('Listing persist failed:', err.message));
      res.json({
        success: true,
        listing,
        message: `Listing status updated to ${status}`
      });
    } else {
      res.status(400).json({ error: 'Invalid status. Use EXPIRED, OPEN, or COMPLETED' });
    }
  } catch (error) {
    console.error('Update listing status error:', error);
    res.status(500).json({ error: 'Failed to update listing status' });
  }
});

router.executeClaim = executeClaim;
module.exports = router;