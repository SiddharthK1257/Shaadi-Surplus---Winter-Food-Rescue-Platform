const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const dotenv = require('dotenv');

dotenv.config();

const authRouter = require('./handlers/auth');
const listingsRouter = require('./handlers/listings');
const claimsRouter = require('./handlers/claims');
const adminRouter = require('./handlers/admin');
const notificationsRouter = require('./handlers/notifications');
const shelterRouter = require('./handlers/shelter');
const securityMiddleware = require('./middleware/security');

const app = express();

// Helmet security headers
app.use(helmet());

// CORS configuration supporting localhost & configured origins and PATCH requests
const allowedOrigins = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:5174',
  'http://127.0.0.1:5174',
  process.env.CORS_ORIGIN
].filter(Boolean);

app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    return callback(null, false);
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With']
}));

// Request size limit
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// Input sanitizer
app.use(securityMiddleware.inputSanitizer);

// Rate limiting
app.use('/api/admin/', securityMiddleware.adminLimiter);
app.use('/api/', securityMiddleware.globalLimiter);

// Additional security headers
app.use(securityMiddleware.securityHeaders);

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// API Routes
app.use('/api/auth', authRouter);
app.use('/api/listings', listingsRouter);
app.use('/api/claims', claimsRouter);
app.use('/api/admin', adminRouter);
app.use('/api/notifications', notificationsRouter);
app.use('/api/shelter', shelterRouter);

// Scheduled service references
app.set('snsService', require('./services/notification-service'));
app.set('expiryService', require('./services/expiry-service'));

// 404 Handler
app.use((req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

// Error Handling Middleware
app.use(securityMiddleware.errorHandler);

const PORT = process.env.PORT || 3001;

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Shaadi Surplus Backend running on port ${PORT}`);
    console.log(`Environment: ${process.env.NODE_ENV || 'development'}`);
    console.log(`API Base URL: http://localhost:${PORT}/api`);
    console.log(`SNS Notification Service: ${process.env.AWS_SNS_ENABLED === 'true' ? 'Configured' : 'In-app fallback (default)'}`);
    console.log(`EventBridge Expiry Service: Scheduled Lambda ready`);
  });
}

module.exports = app;
