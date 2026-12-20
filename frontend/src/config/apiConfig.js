// ShaadiSurplus API Configuration
// Centralized API configuration - do not hardcode URLs in components

// VITE_API_BASE_URL should be set via .env or Vite command
// Example: VITE_API_BASE_URL=https://your-api-gateway-url
// For local development: http://localhost:3001/api
// For production: Your Amplify/API Gateway URL

// The base URL is read from environment variable with sensible defaults
const VITE_API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3001/api';

// Base API configuration
export const API_CONFIG = {
  // Base URL for all API calls
  baseURL: VITE_API_BASE_URL,

  // Timeout configuration (ms)
  timeout: 15000,

  // Retry configuration
  retry: {
    maxAttempts: 3,
    delay: 1000
  },

  // Endpoint paths (relative to baseURL)
  endpoints: {
    // Authentication
    authRegister: '/auth/register',
    authLogin: '/auth/login',
    authMe: '/auth/me',
    authLogout: '/auth/logout',

    // Users
    usersProfile: '/users/profile',
    usersProfileUpdate: '/users/profile',

    // Food Listings
    listings: '/listings',
    listingId: (id) => `/listings/${id}`,
    listingsDonor: (id) => `/listings/donor/${id}`,
    listingAiExtract: '/listings/ai-extract',
    listingMatches: (id) => `/listings/${id}/matches`,

    // Claims
    claims: '/claims',
    myClaims: '/claims/my-claims',
    claimId: (id) => `/claims/${id}`,
    claimStatusUpdate: (id) => `/claims/${id}/status`,

    // Matching
    matching: (id) => `/matching/${id}`,

    // Notifications
    notifications: '/notifications',

    // Admin
    adminUsers: '/admin/users',
    adminListings: '/admin/listings',
    adminAnalytics: '/admin/analytics',
    adminNotifications: '/admin/notifications',

    // Health
    health: '/health'
  }
};

// Helper to build full URL
export const buildURL = (endpoint) => {
  const path = API_CONFIG.endpoints[endpoint];
  if (typeof path === 'function') {
    throw new Error(`Endpoint ${endpoint} requires parameters`);
  }
  return `${API_CONFIG.baseURL}${path}`;
};

// Example usage:
// import { API_CONFIG, buildURL } from './config/apiConfig';
// const url = buildURL('listingId')('123'); // http://localhost:3001/api/listings/123
export default API_CONFIG;