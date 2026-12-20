const express = require('express');
const router = express.Router();
const { authenticateToken } = require('../middleware/auth');
const { notifications } = require('../store/memoryStore');

router.get('/', authenticateToken, (req, res) => {
  const userNotifs = Object.values(notifications)
    .filter(n => n.userId === req.user.userId || req.user.role === 'ADMIN')
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  res.json({
    success: true,
    notifications: userNotifs
  });
});

function markRead(req, res) {
  const notif = notifications[req.params.id];
  if (!notif) {
    return res.status(404).json({ error: 'Notification not found' });
  }
  if (notif.userId !== req.user.userId && req.user.role !== 'ADMIN') {
    return res.status(403).json({ error: 'Not authorized to update this notification' });
  }
  notif.isRead = true;
  notif.read = true;
  res.json({ success: true, notification: notif });
}

router.post('/:id/read', authenticateToken, markRead);
router.patch('/:id/read', authenticateToken, markRead);

module.exports = router;
