// ShaadiSurplus Axios API Service
// Reusable API service with loading states, error states, success notifications,
// authentication persistence, and centralized configuration

import axios from 'axios';
import API_CONFIG from '../config/apiConfig';
import { showSuccessNotification } from './toastService';
import { showErrorNotification } from './toastService';

// Create axios instance with config
const api = axios.create({
  baseURL: API_CONFIG.baseURL,
  timeout: API_CONFIG.timeout,
  headers: {
    'Content-Type': 'application/json',
    // Credentials will be attached per-request for auth persistence
  }
});

// =======================================================
// Request Interceptor - Authentication Persistence
// =======================================================

/**
 * Attach auth token from localStorage for every request
 * This implements automatic authentication persistence
 */
api.interceptors.request.use(
  (config) => {
    // Get token from localStorage
    const token = localStorage.getItem('authToken');

    // Attach token if available (for authenticated routes)
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    // Add timestamp for request tracking
    config.metadata = {
      startTime: new Date().getTime(),
      idempotencyKey: `${config.method.toUpperCase()}:${config.url}:${Date.now()}`
    };

    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

/**
 * Response interceptor - handle loading states, errors, success
 */
api.interceptors.response.use(
  (response) => {
    // Add response metadata for frontend use
    response.config = {
      ...response.config,
      responseTime: new Date().getTime() - response.config.metadata.startTime
    };
    return response;
  },
  (error) => {
    // Handle error states consistently
    const originalRequest = error.config;

    // Determine error source
    if (error.code === 'ECONNABORTED') {
      // Network timeout
      showErrorNotification(
        'Connection Timeout',
        'The request timed out. Please check your connection and try again.'
      );
    } else if (error.response) {
      // Server responded with error status
      const { status, data } = error.response;

      switch (status) {
        case 401:
          // Authentication expired - clear token and redirect to login
          localStorage.removeItem('authToken');
          showErrorNotification(
            'Session Expired',
            'Your session has expired. Please log in again.'
          );
          // Note: Router navigation would happen in the calling component
          break;

        case 403:
          showErrorNotification(
            'Access Denied',
            'You do not have permission to perform this action.'
          );
          break;

        case 409:
          // Conflict (e.g., duplicate claim)
          showErrorNotification(
            'Conflict',
            data.error || 'There was a conflict with your request. Please try again.'
          );
          break;

        case 422:
          // Validation error
          showErrorNotification(
            'Validation Error',
            data.error || 'Please check your input and try again.'
          );
          break;

        case 500:
          showErrorNotification(
            'Server Error',
            'An unexpected server error occurred. Please try again later.'
          );
          break;

        default:
          showErrorNotification(
            'Request Error',
            data.error || `Request failed with status ${status}`
          );
      }
    } else if (error.request) {
      // Network error - no response received
      showErrorNotification(
        'Network Error',
        'Unable to connect to the server. Please check your internet connection and try again.'
      );
    } else {
      // Other error
      showErrorNotification(
        'Error',
        error.message || 'An unexpected error occurred.'
      );
    }

    return Promise.reject(error);
  }
);

// =======================================================
// API Service Methods
// =======================================================

/**
 * Generic GET request with loading/error/empty state support
 * @param {string} endpoint - API endpoint key from apiConfig
 * @param {Object} config - Optional config overrides
 * @returns {Promise<Object>} { data, loading, error, empty }
 */
export const get = async (endpoint, config = {}) => {
  const { showLoading = true, onSuccess } = config;

  try {
    // In a real React component, loading state would be managed by useState
    // Here we just make the API call
    const response = await api.get(endpoint);

    // Handle success
    if (onSuccess) {
      onSuccess(response.data);
    }

    return {
      data: response.data,
      loading: false,
      error: null,
      success: true
    };
  } catch (error) {
    return {
      data: null,
      loading: false,
      error: error.response?.data?.error || error.message,
      success: false
    };
  }
};

/**
 * Generic POST request with success notification support
 * @param {string} endpoint - API endpoint key
 * @param {Object} data - Request body data
 * @param {Object} config - Optional config overrides
 * @returns {Promise<Object>} { data, loading, error, success }
 */
export const post = async (endpoint, data, config = {}) => {
  const { showSuccess = true, onSuccess, showLoading } = config;

  try {
    const response = await api.post(endpoint, data);

    // Show success notification (default behavior)
    if (showSuccess && response.data.success) {
      const defaultMessages = {
        authRegister: 'Account created successfully!',
        authLogin: 'Logged in successfully!',
        listingCreated: 'Listing created successfully!',
        listingUpdated: 'Listing updated successfully!',
        claimCreated: 'Claim submitted successfully!',
        profileUpdated: 'Profile updated successfully!',
      };

      const message = defaultMessages[endpoint] || 'Operation completed successfully!';
      showSuccessNotification(message);
    }

    if (onSuccess) {
      onSuccess(response.data);
    }

    return {
      data: response.data,
      loading: false,
      error: null,
      success: true
    };
  } catch (error) {
    return {
      data: null,
      loading: false,
      error: error.response?.data?.error || error.message,
      success: false
    };
  }
};

/**
 * Generic PUT/PATCH request
 * @param {string} endpoint - API endpoint key
 * @param {Object} data - Request body data
 * @param {Object} config - Optional config overrides
 * @returns {Promise<Object>}
 */
export const put = async (endpoint, data, config = {}) => {
  const { showSuccess = true, onSuccess } = config;
  try {
    const response = await api.put(endpoint, data);
    if (showSuccess && response.data.success) {
      showSuccessNotification('Operation completed successfully!');
    }
    if (onSuccess) {
      onSuccess(response.data);
    }
    return {
      data: response.data,
      loading: false,
      error: null,
      success: true
    };
  } catch (error) {
    return {
      data: null,
      loading: false,
      error: error.response?.data?.error || error.message,
      success: false
    };
  }
};

export const patch = async (endpoint, data, config = {}) => {
  const { showSuccess = true, onSuccess } = config;
  try {
    const response = await api.patch(endpoint, data);
    if (showSuccess && response.data.success) {
      showSuccessNotification('Operation completed successfully!');
    }
    if (onSuccess) {
      onSuccess(response.data);
    }
    return {
      data: response.data,
      loading: false,
      error: null,
      success: true
    };
  } catch (error) {
    return {
      data: null,
      loading: false,
      error: error.response?.data?.error || error.message,
      success: false
    };
  }
};

/**
 * Generic DELETE request
 * @param {string} endpoint - API endpoint key
 * @param {Object} config - Optional config overrides
 * @returns {Promise<Object>}
 */
export const remove = async (endpoint, config = {}) => {
  try {
    const response = await api.delete(endpoint);

    if (config.showSuccess && response.data.success) {
      showSuccessNotification('Operation completed successfully!');
    }

    return {
      data: response.data,
      loading: false,
      error: null,
      success: true
    };
  } catch (error) {
    return {
      data: null,
      loading: false,
      error: error.response?.data?.error || error.message,
      success: false
    };
  }
};

// ======================================================
// Specialized API Methods for ShaadiSurplus
// ======================================================

/**
 * Authentication API methods
 */
export const authApi = {
  register: (data) =>
    post('/auth/register', data, { showSuccess: false }),

  login: (data) =>
    post('/auth/login', data, { showSuccess: false }),

  me: (config = {}) => get('/auth/me', config),

  logout: () => {
    localStorage.removeItem('authToken');
    return post('/auth/logout', {}, { showSuccess: false });
  }
};

/**
 * Listings API methods
 */
export const listingsApi = {
  getAll: (filters = {}, config = {}) => get('/listings', config),

  getMyListings: (config = {}) => get('/listings/donor', config),

  create: (data) =>
    post('/listings', data, {
      showSuccess: true,
      defaultMessages: { listingCreated: 'Listing created successfully!' }
    }),

  getById: (id, config = {}) => get(`/listings/${id}`, config),

  update: (id, data) =>
    put(`/listings/${id}`, data),

  delete: (id, config = {}) =>
    remove(`/listings/${id}`, config),

  aiExtract: (data) =>
    post('/listings/ai-extract', data, { showSuccess: false }),

  getMatches: (id, filters = {}, config = {}) =>
    post(`/listings/${id}/matches`, filters, config)
};

/**
 * Claims API methods
 */
export const claimsApi = {
  getMyClaims: (config = {}) => get('/claims/my-claims', config),

  createClaim: (id, data) =>
    post(`/claims/${id}`, data, { showSuccess: true, defaultMessages: { claimCreated: 'Claim submitted successfully!' } }),

  getClaim: (id, config = {}) => get(`/claims/${id}`, config),

  updateStatus: (id, data) =>
    post(`/claims/${id}/status`, data, { showSuccess: true })
};

/**
 * Matching API methods
 */
export const matchingApi = {
  getMatches: (listingId, filters = {}, config = {}) =>
    post(`/listings/${listingId}/matches`, filters, config)
};

/**
 * Notifications API methods
 */
export const notificationsApi = {
  getMyNotifications: (config = {}) => get('/notifications', config),

  markAsRead: (id, config = {}) =>
    post(`/notifications/${id}/read`, {}, config)
};

/**
 * Admin API methods
 */
export const adminApi = {
  getUsers: (roleFilter = '', config = {}) => {
    const endpoint = roleFilter ? `/admin/users?role=${roleFilter}` : '/admin/users';
    return get(endpoint, config);
  },

  getListings: (statusFilter = '', config = {}) => {
    const endpoint = statusFilter ? `/admin/listings?status=${statusFilter}` : '/admin/listings';
    return get(endpoint, config);
  },

  getAnalytics: (config = {}) => get('/admin/analytics', config),

  getNotifications: (config = {}) => get('/admin/notifications', config),

  verifyUser: (userId, config = {}) =>
    post(`/admin/users/${userId}/verify`, {}, config),

  reviewListing: (listingId, config = {}) =>
    post(`/admin/listings/${listingId}/review`, {}, config)
};

/**
 * Export all API methods for easy importing
 */
export default {
  API_CONFIG,
  authApi,
  listingsApi,
  claimsApi,
  matchingApi,
  notificationsApi,
  adminApi
};

// Export configured axios instance and helpers
export { api, buildURL };