const express = require('express');
const router = express.Router();
const { authenticateToken, authorizeRoles } = require('../middleware/auth');
const { users, listings, claims, notifications, saveListing, saveUser, deleteUser } = require('../store/memoryStore');

// ADMIN: Get all users with optional role filter
router.get('/users', authenticateToken, authorizeRoles(['ADMIN']), (req, res) => {
  try {
    const { role } = req.query;
    let allUsers = Object.values(users);

    if (role) {
      allUsers = allUsers.filter(u => u.role === role);
    }

    const safeUsers = allUsers.map(u => ({
      userId: u.userId,
      fullName: u.fullName,
      email: u.email,
      phone: u.phone,
      role: u.role,
      organizationName: u.organizationName,
      isVerified: u.isVerified,
      createdAt: u.createdAt
    }));

    res.json({
      success: true,
      count: safeUsers.length,
      users: safeUsers
    });
  } catch (error) {
    console.error('Get users error:', error);
    res.status(500).json({ error: 'Failed to fetch users' });
  }
});

function handleVerifyUser(req, res) {
  try {
    const { userId } = req.params;

    if (!users[userId]) {
      return res.status(404).json({ error: 'User not found' });
    }

    users[userId].isVerified = !users[userId].isVerified;
    saveUser(users[userId]).catch((err) => console.error('User persist failed:', err.message));

    res.json({
      success: true,
      user: {
        userId: users[userId].userId,
        fullName: users[userId].fullName,
        role: users[userId].role,
        isVerified: users[userId].isVerified
      },
      message: `User ${users[userId].isVerified ? 'verified' : 'unverified'} successfully`
    });
  } catch (error) {
    console.error('User verification error:', error);
    res.status(500).json({ error: 'Failed to update user verification' });
  }
}

router.patch('/users/:userId/verify', authenticateToken, authorizeRoles(['ADMIN']), handleVerifyUser);
router.post('/users/:userId/verify', authenticateToken, authorizeRoles(['ADMIN']), handleVerifyUser);

// ADMIN: Get all listings with optional status filter
router.get('/listings', authenticateToken, authorizeRoles(['ADMIN']), (req, res) => {
  try {
    const { status } = req.query;
    let allListings = Object.values(listings);

    if (status) {
      allListings = allListings.filter(l => l.status === status);
    }

    res.json({
      success: true,
      count: allListings.length,
      listings: allListings
    });
  } catch (error) {
    console.error('Get admin listings error:', error);
    res.status(500).json({ error: 'Failed to fetch admin listings' });
  }
});

// ADMIN: Moderate listing status
router.patch('/listings/:listingId/moderate', authenticateToken, authorizeRoles(['ADMIN']), (req, res) => {
  const listing = listings[req.params.listingId];
  if (!listing) {
    return res.status(404).json({ error: 'Listing not found' });
  }
  const { status } = req.body || {};
  const validStatuses = ['OPEN', 'CLAIMED', 'COMPLETED', 'EXPIRED', 'CANCELLED'];
  if (!validStatuses.includes(status)) {
    return res.status(400).json({ error: 'Invalid status' });
  }
  listing.status = status;
  listing.updatedAt = new Date().toISOString();
  saveListing(listing).catch((err) => console.error('Listing persist failed:', err.message));
  res.json({ success: true, listing });
});

// ADMIN: Delete listing
router.delete('/listings/:listingId', authenticateToken, authorizeRoles(['ADMIN']), (req, res) => {
  const listing = listings[req.params.listingId];
  if (!listing) {
    return res.status(404).json({ error: 'Listing not found' });
  }
  delete listings[req.params.listingId];
  deleteUser('listings', req.params.listingId).catch((err) => console.error('Listing delete failed:', err.message));
  res.json({ success: true, message: 'Listing deleted' });
});

// ADMIN: Get all claims
router.get('/claims', authenticateToken, authorizeRoles(['ADMIN']), (req, res) => {
  try {
    const { status } = req.query;
    let allClaims = Object.values(claims);

    if (status) {
      allClaims = allClaims.filter(c => c.claimStatus === status);
    }

    res.json({
      success: true,
      count: allClaims.length,
      claims: allClaims
    });
  } catch (error) {
    console.error('Get admin claims error:', error);
    res.status(500).json({ error: 'Failed to fetch admin claims' });
  }
});

router.get('/shelters', authenticateToken, authorizeRoles(['ADMIN']), (req, res) => {
  const shelters = Object.values(users)
    .filter(u => u.role === 'SHELTER' || u.role === 'NGO')
    .map(u => ({
      id: u.userId,
      name: u.organizationName || u.fullName,
      location: u.address || 'Registered Shelter'
    }));
  res.json({ success: true, shelters });
});

router.get('/volunteers', authenticateToken, authorizeRoles(['ADMIN']), (req, res) => {
  const volunteers = Object.values(users)
    .filter(u => u.role === 'VOLUNTEER')
    .map(u => ({
      id: u.userId,
      fullName: u.fullName,
      totalServingsDelivered: 0
    }));
  res.json({ success: true, volunteers });
});

// ADMIN: Get analytics/dashboard data
router.get('/analytics', authenticateToken, authorizeRoles(['ADMIN']), (req, res) => {
  try {
    const allUsers = Object.values(users);
    const allListings = Object.values(listings);
    const allClaims = Object.values(claims);

    const activeListings = allListings.filter(l => l.status === 'OPEN' || l.status === 'AVAILABLE').length;
    const totalServingsRescued = allListings
      .filter(l => l.status === 'COMPLETED')
      .reduce((sum, l) => sum + (Number(l.servings) || 0), 0);

    const analytics = {
      totalUsers: allUsers.length,
      totalDonors: allUsers.filter(u => u.role === 'DONOR').length,
      totalReceivers: allUsers.filter(u => u.role === 'RECEIVER').length,
      totalShelters: allUsers.filter(u => u.role === 'SHELTER' || u.role === 'NGO').length,
      totalAdmins: allUsers.filter(u => u.role === 'ADMIN').length,

      totalListings: allListings.length,
      activeListings,
      openListings: activeListings,
      claimedListings: allListings.filter(l => l.status === 'CLAIMED').length,
      completedListings: allListings.filter(l => l.status === 'COMPLETED').length,
      expiredListings: allListings.filter(l => l.status === 'EXPIRED').length,

      totalClaims: allClaims.length,
      pendingClaims: allClaims.filter(c => c.claimStatus === 'PENDING').length,
      acceptedClaims: allClaims.filter(c => c.claimStatus === 'ACCEPTED' || c.claimStatus === 'CONFIRMED').length,
      inProgressClaims: allClaims.filter(c => c.claimStatus === 'IN_PROGRESS').length,
      completedClaims: allClaims.filter(c => c.claimStatus === 'COMPLETED').length,
      cancelledClaims: allClaims.filter(c => c.claimStatus === 'CANCELLED').length,

      totalServingsRescued,
      totalRescuedServings: totalServingsRescued,

      platformUptime: '100%',
      lastUpdated: new Date().toISOString()
    };

    res.json({
      success: true,
      analytics
    });
  } catch (error) {
    console.error('Get analytics error:', error);
    res.status(500).json({ error: 'Failed to fetch analytics' });
  }
});

// ADMIN: Get notifications
router.get('/notifications', authenticateToken, authorizeRoles(['ADMIN']), (req, res) => {
  try {
    const allNotifications = Object.values(notifications);
    const sortedNotifications = allNotifications.sort((a, b) =>
      new Date(b.createdAt) - new Date(a.createdAt)
    );

    res.json({
      success: true,
      count: sortedNotifications.length,
      notifications: sortedNotifications
    });
  } catch (error) {
    console.error('Get admin notifications error:', error);
    res.status(500).json({ error: 'Failed to fetch notifications' });
  }
});

// ADMIN: Mark notification as read
router.patch('/notifications/:notificationId/read', authenticateToken, authorizeRoles(['ADMIN']), (req, res) => {
  try {
    const { notificationId } = req.params;

    if (!notifications[notificationId]) {
      return res.status(404).json({ error: 'Notification not found' });
    }

    notifications[notificationId].isRead = true;
    notifications[notificationId].read = true;
    const store = require('../store/memoryStore');
    if (store.persistNotification) store.persistNotification(notifications[notificationId]);

    res.json({
      success: true,
      message: 'Notification marked as read'
    });
  } catch (error) {
    console.error('Mark notification as read error:', error);
    res.status(500).json({ error: 'Failed to mark notification as read' });
  }
});

module.exports = router;
