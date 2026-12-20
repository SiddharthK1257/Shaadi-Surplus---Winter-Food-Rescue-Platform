// ShaadiSurplus Security Middleware
// Implements Feature 12: Security and reliability best practices

const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const rateLimit = require('express-rate-limit');

// ==================================----------------------
// Rate Limiting Configuration
// ==========================================

// Global rate limiter - 500 requests per 15 minutes
const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 500,
  message: { error: 'Too many requests. Please try again after 15 minutes.' },
  standardHeaders: true,
  legacyHeaders: false
});

// Auth rate limiter - 30 attempts per 15 minutes
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  skipSuccessfulRequests: true,
  message: { error: 'Too many login attempts. Please try again after 15 minutes.' },
  standardHeaders: true,
  legacyHeaders: false
});

// Admin rate limiter - 100 requests per 15 minutes
const adminLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  message: { error: 'Too many admin requests. Please try again after 15 minutes.' },
  standardHeaders: true,
  legacyHeaders: false
});

// ==================================----------------------
// Security Headers Middleware (Helmet already handles this,
// but this adds any additional headers)
// ==========================================

function securityHeaders(req, res, next) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'");
  next();
}

// =======================================================
// Input Validation Sanitizer
// =======================================================

function inputSanitizer(req, res, next) {
  // Sanitize string fields in request body
  if (req.body && typeof req.body === 'object') {
    const sanitizeObject = (obj) => {
      if (Array.isArray(obj)) {
        return obj.map(item => sanitizeObject(item));
      }

      const sanitized = {};
      for (const [key, value] of Object.entries(obj)) {
        if (typeof value === 'string') {
          // Strip HTML/Script tags to prevent XSS
          sanitized[key] = value
            .replace(/<script[^>]*>.*?<\/script>/gi, '')
            .replace(/<[^>]+>/g, '')
            .replace(/on\w+\s*=/gi, '')
            .trim();
        } else if (typeof value === 'object' && value !== null) {
          sanitized[key] = sanitizeObject(value);
        } else {
          sanitized[key] = value;
        }
      }
      return sanitized;
    };

    req.body = sanitizeObject(req.body);
  }

  // Sanitize query parameters
  if (req.query && typeof req.query === 'object') {
    req.query = inputSanitizeObject(req.query);
  }

  next();
}

function inputSanitizeObject(obj) {
  const sanitized = {};
  for (const [key, value] of Object.entries(obj)) {
    if (typeof value === 'string') {
      sanitized[key] = value
        .replace(/<script[^>]*>.*?<\/script>/gi, '')
        .replace(/<[^>]+>/g, '')
        .replace(/on\w+\s*=/gi, '')
        .trim();
    } else if (typeof value === 'object' && value !== null) {
      sanitized[key] = inputSanitizeObject(value);
    } else {
      sanitized[key] = value;
    }
  }
  return sanitized;
}

// =======================================================
// JWT Token Validation with Role Enforcement
// =======================================================

function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1]; // Bearer <token>

  if (!token) {
    return res.status(401).json({ error: 'Access denied. No token provided.' });
  }

  jwt.verify(token, process.env.JWT_SECRET || 'shaadi-surplus-secret', (err, user) => {
    if (err) {
      // Distinguish between expired vs invalid token
      if (err.name === 'TokenExpiredError') {
        return res.status(401).json({ error: 'Session expired. Please log in again.' });
      }
      return res.status(403).json({ error: 'Invalid or corrupted token.' });
    }

    // Attach user to request - never trust role from client
    req.user = {
      userId: user.userId,
      role: user.role,
      // Never include: password, cognitoSub, or other sensitive fields
    };

    next();
  });
}

// Role-based Authorization Middleware
function authorizeRoles(allowedRoles) {
  const roles = Array.isArray(allowedRoles) ? allowedRoles : [allowedRoles];
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({
        error: 'Forbidden. Insufficient permissions.',
        requiredRoles: roles,
        userRole: req.user?.role
      });
    }
    next();
  };
}

// Optional authentication - doesn't fail if no token present
function optionalAuth(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    // No token - set anonymous user and continue
    req.user = { userId: 'anonymous', role: 'GUEST' };
    return next();
  }

  jwt.verify(token, process.env.JWT_SECRET || 'shaadi-surplus-secret', (err, user) => {
    if (err) {
      // Invalid token - continue without setting user
      return next();
    }

    req.user = {
      userId: user.userId,
      role: user.role
    };
    next();
  });
}

// =======================================================
// Protection Against Unauthorized Claims
// =======================================================

function verifyListingAuthorization(listingId, userId, userRole) {
  const { listings } = require('../store/memoryStore');
  const listing = listings[listingId];

  if (!listing) {
    return { authorized: false, error: 'Listing not found' };
  }

  // Role-based authorization
  const isOwner = listing.donorId === userId;
  const isAdmin = userRole === 'ADMIN';

  if (isOwner || isAdmin) {
    return { authorized: true };
  }

  return {
    authorized: false,
    error: 'Not authorized to modify this listing. Only the donor or admin can perform this action.',
    listingStatus: listing.status
  };
}

// Protection against duplicate requests
function preventDuplicateRequests(req, res, next) {
  // Generate idempotency key from request
  const idempotencyKey = `${req.method}:${req.path}:${req.query.id || req.params.id || 'unknown'}:${Date.now()}`;

  // Store the key in request for later verification (simplified)
  req.idempotencyKey = idempotencyKey;

  // In production, would check Redis or DynamoDB for previous requests
  // with this key to prevent duplicate processing

  next();
}

// =======================================================
// Error Handling Middleware
// =======================================================

function errorHandler(err, req, res, next) {
  console.error('ERROR:', err);

  // Determine status code
  const statusCode = err.statusCode || 500;

  // Don't expose stack traces in production
  const errorResponse = {
    error: statusCode === 500 ? 'Internal server error' : err.message,
    ...(process.env.NODE_ENV !== 'production' && { stack: err.stack })
  };

  res.status(statusCode).json(errorResponse);
}

// =======================================================
// CORS Configuration Helper
// =======================================================

function corsConfiguration(allowedOrigins) {
  return (req, res, next) => {
    const origin = req.headers.origin;

    if (allowedOrigins && allowedOrigins.includes(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
    }

    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');
    res.setHeader('Access-Control-Allow-Credentials', 'true');

    // Handle OPTIONS preflight
    if (req.method === 'OPTIONS') {
      return res.status(200).end();
    }

    next();
  };
}

// Export all security functions
module.exports = {
  globalLimiter,
  authLimiter,
  adminLimiter,
  securityHeaders,
  inputSanitizer,
  authenticateToken,
  authorizeRoles,
  optionalAuth,
  verifyListingAuthorization,
  preventDuplicateRequests,
  errorHandler,
  corsConfiguration,
  verifyListingAuthorization
};