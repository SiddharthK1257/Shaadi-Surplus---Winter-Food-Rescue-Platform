// Comprehensive Test for Shaadi Surplus Key Features
// Tests: Registration, Login, Listing Creation, AI Extraction, Matching, Claims
// Extended for Winter Food Rescue 2026 campaign

const request = require('supertest');
const app = require('../src/index.js');

let server;
let authToken;
let createdListingId;

// Ensure a valid donor token is available before tests that need one.
// (beforeEach used to null authToken, which broke every later test — fixed here.)
async function ensureAuth() {
  if (authToken) return;
  const registerRes = await request(app)
    .post('/api/auth/register')
    .send({
      fullName: 'Test Donor',
      email: 'donor@test.com',
      phone: '+91 98765 43210',
      role: 'DONOR',
      organizationName: 'Test Catering',
      password: 'Test@1234'
    }).catch(() => {});
  if (registerRes && registerRes.body && registerRes.body.token) {
    authToken = registerRes.body.token;
  } else {
    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'donor@test.com', password: 'Test@1234' });
    authToken = loginRes.body.token;
  }
}

describe('Shaadi Surplus API', () => {
  beforeAll((done) => {
    server = app.listen(0, () => {
      const port = server.address().port;
      done();
    });
  });

  afterAll((done) => {
    server.close(done);
  });

  beforeEach(() => {
    createdListingId = null;
  });

  describe('Authentication', () => {
    it('should register a new donor user', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({
          fullName: 'Test Donor',
          email: 'donor@test.com',
          phone: '+91 98765 43210',
          role: 'DONOR',
          organizationName: 'Test Catering',
          password: 'Test@1234'
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.user.role).toBe('DONOR');
      expect(res.body.token).toBeDefined();
      authToken = res.body.token;
    });

    it('should login a registered user', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({
          email: 'donor@test.com',
          password: 'Test@1234'
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.user.role).toBe('DONOR');
      expect(res.body.token).toBeDefined();
    });

    it('should reject login with wrong password', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({
          email: 'donor@test.com',
          password: 'wrongpassword'
        });

      expect(res.status).toBe(401);
      expect(res.body.error).toBe('Invalid credentials');
    });
  });

  describe('Listings', () => {
    beforeEach(async () => {
      // Register a donor first
      await request(app)
        .post('/api/auth/register')
        .send({
          fullName: 'Test Donor Listings',
          email: 'donor2@test.com',
          phone: '+91 98765 43211',
          role: 'DONOR',
          organizationName: 'Test Catering',
          password: 'Test@1234'
        }).catch(() => {}); // Ignore if already exists
    });

    it('should create a food listing', async () => {
      await ensureAuth();
      const res = await request(app)
        .post('/api/listings')
        .set('Authorization', `Bearer ${authToken || 'test-token'}`)
        .send({
          foodName: 'Vegetable Biryani',
          foodType: 'VEG',
          servings: 80,
          quantity: '80 plates',
          safePickupDeadline: new Date(Date.now() + 86400000).toISOString(),
          pickupLocation: 'Bhagalpur, Bihar',
          latitude: 25.4,
          longitude: 81.9,
          storageConditions: 'Refrigerated',
          description: 'Leftover vegetable biryani from wedding celebration',
          eventType: 'Wedding',
          campaignType: 'Winter Food Rescue 2026',
          safetyVerification: {
            visualInspection: true,
            temperatureCheck: true,
            packagingCheck: true,
            verifiedAt: new Date().toISOString(),
            verifiedBy: 'test-user'
          }
        });

      expect([200, 201]).toContain(res.status);
      if (res.body.success) {
        expect(res.body.listing.foodName).toBe('Vegetable Biryani');
        expect(res.body.listing.status).toBe('OPEN');
        createdListingId = res.body.listing.listingId;
      }
    });

    it('should fetch donor listings', async () => {
      const res = await request(app)
        .get('/api/listings')
        .set('Authorization', `Bearer ${authToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(Array.isArray(res.body.listings)).toBe(true);
    });

    it('should fetch stats', async () => {
      const res = await request(app)
        .get('/api/listings/stats');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.stats).toBeDefined();
      expect(res.body.stats.totalListings).toBeGreaterThan(0);
    });
  });

  describe('Winter Food Rescue 2026 Campaign', () => {
    it('should filter listings by campaign type', async () => {
      const res = await request(app)
        .get('/api/listings')
        .query({ campaignType: 'Winter Food Rescue 2026' });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(Array.isArray(res.body.listings)).toBe(true);
    });

    it('should filter listings by event type', async () => {
      const res = await request(app)
        .get('/api/listings')
        .query({ eventType: 'Wedding' });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    });

    it('should fetch winter campaign impact stats', async () => {
      const res = await request(app)
        .get('/api/listings/stats')
        .query({ campaign: 'Winter Food Rescue 2026' });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.winterImpact).toBeDefined();
      expect(res.body.winterImpact.mealsRescued).toBeDefined();
      expect(res.body.winterImpact.kgFoodSaved).toBeDefined();
    });

    it('should create listing with winter campaign fields', async () => {
      await ensureAuth();
      const testToken = authToken || 'test-token';
      const res = await request(app)
        .post('/api/listings')
        .set('Authorization', `Bearer ${testToken}`)
        .send({
          foodName: 'Christmas Feast Leftovers',
          foodType: 'MIXED',
          servings: 100,
          quantity: '100 servings mixed feast',
          safePickupDeadline: new Date(Date.now() + 86400000).toISOString(),
          pickupLocation: 'Community Hall, Sector 15',
          eventType: 'Christmas',
          campaignType: 'Winter Food Rescue 2026',
          preparationDateTime: new Date().toISOString(),
          pickupUrgency: 'High',
          storageConditions: 'Hot food containers',
          safetyVerification: {
            visualInspection: true,
            temperatureCheck: true,
            packagingCheck: true,
            verifiedAt: new Date().toISOString(),
            verifiedBy: 'donor-1'
          }
        });

      expect([200, 201]).toContain(res.status);
      if (res.body.success) {
        expect(res.body.listing.eventType).toBe('Christmas');
        expect(res.body.listing.campaignType).toBe('Winter Food Rescue 2026');
        expect(res.body.listing.pickupUrgency).toBe('High');
      }
    });
  });

  describe('AI Extraction', () => {
    it('should extract food details from natural language', async () => {
      // First need a valid token
      if (!authToken) {
        const registerRes = await request(app)
          .post('/api/auth/register')
          .send({
            fullName: 'AI Test Donor',
            email: 'ai-test@test.com',
            phone: '+91 98765 43212',
            role: 'DONOR',
            organizationName: 'AI Test',
            password: 'Test@1234'
          });
        authToken = registerRes.body.token;
      }

      const res = await request(app)
        .post('/api/listings/ai-extract')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          rawInput: 'After our Christmas party we have 50 plates of vegetable biryani and 30 servings of dessert. The food is ready for pickup at the community center near the mall. We need it picked up within 6 hours.'
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.foodName).toBeDefined();
      expect(res.body.estimatedServings).toBeGreaterThan(0);
    });

    it('should detect event type from natural language', async () => {
      if (!authToken) {
        const registerRes = await request(app)
          .post('/api/auth/register')
          .send({
            fullName: 'Event Test Donor',
            email: 'event-test@test.com',
            phone: '+91 98765 43213',
            role: 'DONOR',
            organizationName: 'Event Test',
            password: 'Test@1234'
          });
        authToken = registerRes.body.token;
      }

      const res = await request(app)
        .post('/api/listings/ai-extract')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          rawInput: 'We had a beautiful wedding reception tonight with 200 guests. We have surplus food including dal, rice, and sweets ready for pickup near the temple.'
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      // Should detect Wedding as event type
      expect(res.body.eventType).toBe('Wedding');
    });
  });

  describe('Food Safety Verification', () => {
    it('should require food safety verification for listing creation', async () => {
      await ensureAuth();
      const testToken = authToken || 'test-token';
      const res = await request(app)
        .post('/api/listings')
        .set('Authorization', `Bearer ${testToken}`)
        .send({
          foodName: 'Test Food',
          foodType: 'VEG',
          servings: 20,
          safePickupDeadline: new Date(Date.now() + 86400000).toISOString(),
          pickupLocation: 'Test Location'
        });

      expect(res.status).toBe(400);
      expect(res.body.error).toContain('safety verification');
    });

    it('should mark food as SAFE only after all checks pass', async () => {
      await ensureAuth();
      const testToken = authToken || 'test-token';
      const res = await request(app)
        .post('/api/listings')
        .set('Authorization', `Bearer ${testToken}`)
        .send({
          foodName: 'Verified Food',
          foodType: 'VEG',
          servings: 30,
          safePickupDeadline: new Date(Date.now() + 86400000).toISOString(),
          pickupLocation: 'Verified Location',
          safetyVerification: {
            visualInspection: true,
            temperatureCheck: true,
            packagingCheck: true
          }
        });

      expect([200, 201]).toContain(res.status);
      if (res.body.success) {
        expect(res.body.listing.safetyStatus.isVerified).toBe(true);
      }
    });
  });
});