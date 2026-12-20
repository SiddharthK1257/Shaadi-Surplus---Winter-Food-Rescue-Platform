const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const rateLimit = require('express-rate-limit');
const { authenticateToken } = require('../middleware/auth');
const { users, nextUserId, sanitizeUser, saveUser } = require('../store/memoryStore');

// Rate limiter for auth mutation routes (login/register)
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  skipSuccessfulRequests: true,
  message: { error: 'Too many login attempts. Please try again after 15 minutes.' },
  standardHeaders: true,
  legacyHeaders: false
});

// Register - role-based with critical security: no self-admin assignment
router.post('/register', authLimiter, async (req, res) => {
  try {
    const { fullName, email, phone, role, organizationName, password } = req.body;

    if (!fullName || !email || !role || !password) {
      return res.status(400).json({ error: 'fullName, email, role, and password are required' });
    }

    if (role === 'ADMIN') {
      return res.status(403).json({
        error: 'Admin role assignment not available through public registration. Admins must be verified by existing administrators.'
      });
    }

    const validRoles = ['DONOR', 'RECEIVER', 'SHELTER', 'NGO', 'VOLUNTEER'];
    if (!validRoles.includes(role)) {
      return res.status(400).json({
        error: 'Invalid role. Valid roles: DONOR, RECEIVER, SHELTER, NGO, VOLUNTEER'
      });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existing = Object.values(users).find(u => u.email.toLowerCase() === normalizedEmail);
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const userId = nextUserId();
    const cognitoSub = `cog_${userId}`;
    const now = new Date().toISOString();

    const user = {
      userId,
      cognitoSub,
      fullName: fullName.trim(),
      email: normalizedEmail,
      phone: phone || '',
      role,
      organizationName: organizationName || '',
      password: hashedPassword,
      isVerified: true,
      createdAt: now,
      updatedAt: now
    };

    users[userId] = user;
    saveUser(user).catch((err) => console.error('User persist failed:', err.message));

    const token = jwt.sign(
      { userId, role, cognitoSub: user.cognitoSub },
      process.env.JWT_SECRET || 'shaadi-surplus-secret',
      { expiresIn: '24h' }
    );

    res.status(201).json({
      success: true,
      user: sanitizeUser(user),
      token
    });
  } catch (error) {
    console.error('Register error:', error);
    res.status(500).json({ error: 'Failed to register user' });
  }
});

// Login (rate limited)
router.post('/login', authLimiter, async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const user = Object.values(users).find(u => u.email.toLowerCase() === normalizedEmail);

    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const passwordMatch = await bcrypt.compare(password, user.password);

    if (!passwordMatch) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const token = jwt.sign(
      { userId: user.userId, role: user.role, cognitoSub: user.cognitoSub },
      process.env.JWT_SECRET || 'shaadi-surplus-secret',
      { expiresIn: '24h' }
    );

    res.json({
      success: true,
      user: sanitizeUser(user),
      token
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Failed to login' });
  }
});

// Logout
router.post('/logout', (req, res) => {
  res.json({ success: true, message: 'Logged out successfully' });
});

// Get current user
router.get('/me', authenticateToken, (req, res) => {
  const user = users[req.user.userId];
  if (!user) {
    return res.status(404).json({ error: 'User not found' });
  }
  res.json({
    success: true,
    user: sanitizeUser(user)
  });
});

// Update current user profile
router.patch('/me', authenticateToken, (req, res) => {
  const user = users[req.user.userId];
  if (!user) {
    return res.status(404).json({ error: 'User not found' });
  }

  const { fullName, phone, organizationName } = req.body;
  if (fullName !== undefined && fullName.trim()) {
    user.fullName = fullName.trim();
  }
  if (phone !== undefined) {
    user.phone = phone;
  }
  if (organizationName !== undefined) {
    user.organizationName = organizationName;
  }
  user.updatedAt = new Date().toISOString();
  saveUser(user).catch((err) => console.error('User persist failed:', err.message));

  res.json({
    success: true,
    user: sanitizeUser(user)
  });
});

// Role verification check
router.get('/verification/check', authenticateToken, (req, res) => {
  const user = users[req.user.userId];
  if (!user) {
    return res.status(404).json({ error: 'User not found' });
  }

  const roleRequirements = {
    DONOR: { requiresVerification: false, canPostListings: true, canClaim: true },
    RECEIVER: { requiresVerification: false, canPostListings: false, canClaim: true },
    VOLUNTEER: { requiresVerification: false, canPostListings: false, canClaim: true },
    SHELTER: { requiresVerification: true, canPostListings: false, canClaim: true },
    NGO: { requiresVerification: true, canPostListings: false, canClaim: true }
  };

  const requirements = roleRequirements[req.user.role] || { requiresVerification: false, canPostListings: false, canClaim: false };

  res.json({
    success: true,
    role: req.user.role,
    requiresAdminVerification: req.user.role === 'ADMIN',
    roleRequirements: requirements
  });
});

module.exports = router;
