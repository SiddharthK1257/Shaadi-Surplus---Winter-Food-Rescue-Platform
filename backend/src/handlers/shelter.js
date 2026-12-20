const express = require('express');
const router = express.Router();
const { authenticateToken } = require('../middleware/auth');
const { users, listings, claims, shelterSettings, saveShelterSettings } = require('../store/memoryStore');

function getOrCreateShelterSettings(userId) {
  if (!shelterSettings[userId]) {
    const user = users[userId];
    shelterSettings[userId] = {
      name: user?.organizationName || user?.fullName || 'Community Shelter',
      location: 'Not specified',
      contact: user?.phone || user?.email || 'Not provided',
      capacity: { daily: '100', weekly: '600' },
      foodPreferences: { veg: true, nonVeg: false, cooked: true }
    };
  }
  return shelterSettings[userId];
}

router.get('/profile', authenticateToken, (req, res) => {
  const settings = getOrCreateShelterSettings(req.user.userId);
  res.json({
    success: true,
    profile: {
      name: settings.name,
      location: settings.location,
      contact: settings.contact
    }
  });
});

router.get('/requests', authenticateToken, (req, res) => {
  const active = Object.values(claims)
    .filter(c => c.receiverId === req.user.userId && c.claimStatus !== 'COMPLETED' && c.claimStatus !== 'CANCELLED')
    .map(c => {
      const listing = listings[c.listingId];
      return {
        requestId: c.claimId,
        claimId: c.claimId,
        foodName: listing?.foodName,
        foodType: listing?.foodType || 'MIXED',
        servings: listing?.servings || 0,
        deadline: listing?.safePickupDeadline
      };
    });
  res.json({ success: true, requests: active });
});

router.get('/available-donations', authenticateToken, (req, res) => {
  const availableDonations = Object.values(listings).filter(
    l => l.status === 'OPEN' || l.status === 'AVAILABLE'
  );
  res.json({ success: true, availableDonations });
});

router.get('/collection-history', authenticateToken, (req, res) => {
  const history = Object.values(claims)
    .filter(c => c.receiverId === req.user.userId && c.claimStatus === 'COMPLETED')
    .map(c => {
      const listing = listings[c.listingId];
      return {
        requestId: c.claimId,
        claimId: c.claimId,
        listing,
        listingName: listing?.foodName,
        servings: listing?.servings || 0,
        completedAt: c.completedAt
      };
    });
  res.json({ success: true, history });
});

router.get('/capacity', authenticateToken, (req, res) => {
  const settings = getOrCreateShelterSettings(req.user.userId);
  res.json({
    success: true,
    capacity: settings.capacity,
    foodPreferences: settings.foodPreferences
  });
});

router.put('/capacity', authenticateToken, (req, res) => {
  const settings = getOrCreateShelterSettings(req.user.userId);
  const { daily, weekly } = req.body || {};
  settings.capacity = {
    daily: daily !== undefined ? String(daily) : settings.capacity.daily,
    weekly: weekly !== undefined ? String(weekly) : settings.capacity.weekly
  };
  saveShelterSettings(req.user.userId, settings).catch((err) => console.error('Shelter settings persist failed:', err.message));
  res.json({ success: true, capacity: settings.capacity });
});

router.put('/food-preferences', authenticateToken, (req, res) => {
  const settings = getOrCreateShelterSettings(req.user.userId);
  settings.foodPreferences = {
    ...settings.foodPreferences,
    ...(req.body || {})
  };
  saveShelterSettings(req.user.userId, settings).catch((err) => console.error('Shelter settings persist failed:', err.message));
  res.json({ success: true, foodPreferences: settings.foodPreferences });
});

module.exports = router;
