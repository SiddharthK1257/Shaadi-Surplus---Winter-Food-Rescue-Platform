// ShaadiSurplus Toast Notification Service
// Centralized notifications backed by react-hot-toast

import toast from 'react-hot-toast';

const formatMessage = (title, description) => {
  if (description) return `${title}: ${description}`;
  return title || 'Notification';
};

export const showSuccessNotification = (title, description, duration = 4000) => {
  return toast.success(formatMessage(title, description), { duration });
};

export const showInfoNotification = (title, description, duration = 4000) => {
  return toast(formatMessage(title, description), { duration });
};

export const showLoadingNotification = (title, description) => {
  return toast.loading(formatMessage(title, description));
};

export const dismissToast = (toastId) => {
  toast.dismiss(toastId);
};

export const showOperationSuccess = (message) => {
  return toast.success(message, { duration: 4000 });
};

export const showApiSuccess = (title, message) => {
  return toast.success(formatMessage(title, message), { duration: 4000 });
};

export const showErrorNotification = (title, description, duration = 5000) => {
  return toast.error(formatMessage(title, description), { duration });
};

export const showConnectionError = (title, message) => {
  return toast.error(formatMessage(title, message), { duration: 6000 });
};

export const showValidationErrors = (errors) => {
  const errorMessages = Array.isArray(errors)
    ? errors.map((err) => err.msg || err.message || err).join('. ')
    : String(errors);
  return showErrorNotification('Validation Errors', errorMessages);
};

export const showSessionExpired = () => {
  return toast.error('Session expired. Please log in again to continue.', { duration: 6000 });
};

export const showDemoMode = (message) => {
  return toast(message, { duration: 5000, icon: '🧪' });
};

export const clearAllToasts = () => {
  toast.dismiss();
};

export default {
  showSuccessNotification,
  showErrorNotification,
  showInfoNotification,
  showLoadingNotification,
  dismissToast,
  showOperationSuccess,
  showApiSuccess,
  showConnectionError,
  showValidationErrors,
  showSessionExpired,
  showDemoMode,
  clearAllToasts,
};
