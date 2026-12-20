const { v4: uuidv4 } = require('uuid');
const Ajv = require('ajv');
const ajv = new Ajv({ schemas: [], strict: false });

/**
 * Food listing schema for validation
 */
const listingSchema = {
  type: 'object',
  properties: {
    donorId: { type: 'string' },
    foodName: { type: 'string', minLength: 1 },
    description: { type: 'string' },
    foodType: { type: 'string', enum: ['VEG', 'NON_VEG', 'MIXED'] },
    servings: { type: 'integer', minimum: 1 },
    quantity: { type: 'string', minLength: 1 },
    preparedAt: { type: 'string', format: 'date-time' },
    availableFrom: { type: 'string', format: 'date-time' },
    safePickupDeadline: { type: 'string', format: 'date-time' },
    storageConditions: { type: 'string' },
    pickupLocation: { type: 'string', minLength: 1 },
    latitude: { type: 'number' },
    longitude: { type: 'number' },
    status: { type: 'string', enum: ['OPEN', 'CLAIMED', 'PICKUP_IN_PROGRESS', 'COMPLETED', 'EXPIRED', 'CANCELLED'] },
    claimedBy: { type: 'string' }
  },
  required: ['donorId', 'foodName', 'foodType', 'servings', 'quantity', 'preparedAt', 'safePickupDeadline', 'pickupLocation', 'latitude', 'longitude', 'status'],
  additionalProperties: false
};

const ajvValidateListing = ajv.compile(listingSchema);

/**
 * Claim schema for validation
 */
const claimSchema = {
  type: 'object',
  properties: {
    listingId: { type: 'string', minLength: 1 },
    receiverId: { type: 'string', minLength: 1 }
  },
  required: ['listingId', 'receiverId'],
  additionalProperties: false
};

const ajvValidateClaim = ajv.compile(claimSchema);

/**
 * User schema for validation
 */
const userSchema = {
  type: 'object',
  properties: {
    cognitoSub: { type: 'string', minLength: 1 },
    fullName: { type: 'string', minLength: 1 },
    email: { type: 'string', format: 'email' },
    phone: { type: 'string' },
    role: { type: 'string', enum: ['DONOR', 'RECEIVER', 'ADMIN'] },
    organizationName: { type: 'string' },
    address: { type: 'string' },
    latitude: { type: 'number' },
    longitude: { type: 'number' },
    serviceRadius: { type: 'number', minimum: 0 },
    maxPickupCapacity: { type: 'integer', minimum: 0 },
    isVerified: { type: 'boolean' }
  },
  required: ['cognitoSub', 'fullName', 'email', 'role'],
  additionalProperties: false
};

const ajvValidateUser = ajv.compile(userSchema);

module.exports = {
  ajvValidateListing,
  ajvValidateClaim,
  ajvValidateUser,
  listingSchema
};