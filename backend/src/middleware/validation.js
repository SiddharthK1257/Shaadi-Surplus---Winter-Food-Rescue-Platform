const { body, param, query, validationResult } = require('express-validator');

/**
 * Run validation results and send error response
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 */
const runValidation = (req, res, next) => {
  const result = validationResult(req);
  if (result.isEmpty()) {
    return next();
  }

  const errors = result.array().map(err => ({
    field: err.param,
    message: err.msg
  }));

  return res.status(400).json({
    error: 'Validation failed',
    details: errors
  });
};

/**
 * Validate user registration
 * @returns {Array} Express validator chains
 */
const validateRegister = [
  body('fullName')
    .trim()
    .isLength({ min: 2, max: 50 })
    .withMessage('Full name must be between 2 and 50 characters')
    .escape(),

  body('email')
    .trim()
    .isEmail()
    .withMessage('Must be a valid email address')
    .normalizeEmail()
    .isLength({ max: 100 })
    .withMessage('Email must not exceed 100 characters'),

  body('phone')
    .optional({ values: 'body' })
    .trim()
    .isLength({ min: 10, max: 15 })
    .withMessage('Phone number must be between 10 and 15 digits')
    .isMobilePhone()
    .withMessage('Must be a valid phone number'),

  body('role')
    .trim()
    .isIn(['DONOR', 'RECEIVER', 'SHELTER', 'NGO', 'ADMIN'])
    .withMessage('Role must be one of: DONOR, RECEIVER, SHELTER, NGO, ADMIN'),

  body('organizationName')
    .trim()
    .optional({ values: 'body' })
    .isLength({ min: 2, max: 100 })
    .withMessage('Organization name must be between 2 and 100 characters')
    .escape(),

  body('password')
    .trim()
    .isLength({ min: 8, max: 100 })
    .withMessage('Password must be at least 8 characters')
    .matches(/[A-Z]/)
    .withMessage('Password must contain at least one uppercase letter')
    .matches(/[a-z]/)
    .withMessage('Password must contain at least one lowercase letter')
    .matches(/[0-9]/)
    .withMessage('Password must contain at least one number')
    .matches(/[^a-zA-Z0-9]/)
    .withMessage('Password must contain at least one special character'),

  (req, res, next) => runValidation(req, res, next)]
;

/**
 * Validate user login
 * @returns {Array} Express validator chains
 */
const validateLogin = [
  body('email')
    .trim()
    .isEmail()
    .withMessage('Must be a valid email address')
    .normalizeEmail(),

  body('password')
    .exists({ options: { checkFalsy: true } })
    .withMessage('Password is required'),

  (req, res, next) => runValidation(req, res, next)]
;

/**
 * Validate food listing creation
 * @returns {Array} Express validator chains
 */
const validateCreateListing = [
  body('foodName')
    .trim()
    .isLength({ min: 2, max: 100 })
    .withMessage('Food name must be between 2 and 100 characters')
    .escape(),

  body('foodType')
    .trim()
    .isIn(['VEG', 'NON_VEG', 'MIXED'])
    .withMessage('Food type must be one of: VEG, NON_VEG, MIXED'),

  body('servings')
    .trim()
    .isInt({ min: 1, max: 10000 })
    .withMessage('Servings must be a positive integer between 1 and 10000'),

  body('safePickupDeadline')
    .trim()
    .isISO8601()
    .withMessage('Safe pickup deadline must be a valid ISO8601 date')
    .custom((value) => {
      const deadline = new Date(value);
      const now = new Date();
      // Deadline must be in the future (at least 15 minutes from now)
      if (deadline <= now) {
        throw new Error('Deadline must be in the future, at least 15 minutes from now');
      }
      return true;
    }),

  body('pickupLocation')
    .trim()
    .isLength({ min: 3, max: 200 })
    .withMessage('Pickup location must be between 3 and 200 characters')
    .escape(),

  body('storageConditions')
    .trim()
    .optional({ values: 'body' })
    .isLength({ max: 200 })
    .withMessage('Storage conditions must not exceed 200 characters')
    .optional({ values: 'body' })
    .trim()
    .isLength({ min: 3 })
    .withMessage('Storage conditions must be at least 3 characters if provided')
    .escape(),

  (req, res, next) => runValidation(req, res, next)]
;

/**
 * Validate claim listing
 * @returns {Array} Express validator chains
 */
const validateClaim = [
  param('id')
    .isString()
    .withMessage('Listing ID must be a string')
    .isLength({ min: 3, max: 50 })
    .withMessage('Listing ID must be between 3 and 50 characters'),

  (req, res, next) => runValidation(req, res, next)
];

/**
 * Validate food details endpoint
 * @returns {Array} Express validator chains
 */
const validateFoodDetails = [
  param('id')
    .isString()
    .withMessage('Listing ID must be a string')
    .isLength({ min: 3, max: 50 })
    .withMessage('Listing ID must be between 3 and 50 characters'),

  (req, res, next) => runValidation(req, res, next)
];

/**
 * Validate filter/query parameters for ExploreFood
 * @returns {Array} Express validator chains
 */
const validateExploreFilters = [
  query('veg')
    .optional()
    .isIn(['VEG', 'NON_VEG', ''])
    .withMessage('Veg filter must be VEG, NON_VEG, or empty'),

  query('maxDistance')
    .optional()
    .isInt({ min: 1, max: 500 })
    .withMessage('Max distance must be between 1 and 500 km'),

  query('minServings')
    .optional()
    .isInt({ min: 1 })
    .withMessage('Min servings must be a positive integer'),

  query('sortBy')
    .optional()
    .isIn(['earliestDeadline', 'nearest', 'largestQuantity'])
    .withMessage('Sort by must be earliestDeadline, nearest, or largestQuantity'),

  (req, res, next) => runValidation(req, res, next)
];

module.exports = {
  validateRegister,
  validateLogin,
  validateCreateListing,
  validateClaim,
  validateFoodDetails,
  validateExploreFilters,
  runValidation
};