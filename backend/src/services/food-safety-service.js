/**
 * Food safety verification service
 * Implements mandatory food safety checklist that must be manually verified
 * Never auto-marks food as safe based on AI output alone
 */

/**
 * Food safety verification status structure
 * @typedef {Object} FoodSafetyStatus
 * @property {boolean} visualInspection - Visual inspection verified
 * @property {boolean} temperatureCheck - Temperature check verified
 * @property {boolean} packagingCheck - Packaging/check verification
 */

/**
 * Perform food safety verification checklist
 * All three checks must be manually confirmed by the donor
 * @param {Object} rawInput - The original food description input
 * @param {Object} aiExtraction - The AI-extracted food details
 * @returns {Object} Verification result with status and checklist
 */
function performFoodSafetyVerification(rawInput, aiExtraction) {
  // Initialize all checks as not verified
  const safetyStatus = {
    visualInspection: false,
    temperatureCheck: false,
    packagingCheck: false,
    verifiedAt: new Date().toISOString(),
    verifiedBy: 'donor', // Manual donor verification
    notes: []
  };

  // Mandatory checks that donor must manually verify
  // These are never auto-populated by AI
  safetyStatus.notes.push({
    check: 'visualInspection',
    description: 'Food has been visually inspected and appears safe for consumption',
    status: 'pending',
    requiresDonorConfirmation: true
  });

  safetyStatus.notes.push({
    check: 'temperatureCheck',
    description: 'Food temperature has been checked and is within safe limits',
    status: 'pending',
    requiresDonorConfirmation: true
  });

  safetyStatus.notes.push({
    check: 'packagingCheck',
    description: 'Food is properly packaged and protected from contamination',
    status: 'pending',
    requiresDonorConfirmation: true
  });

  return {
    success: true,
    safetyStatus,
    message: 'Food safety verification checklist initialized. Donor must manually verify all three checks before publishing.',
    requiresManualVerification: true,
    // CRITICAL: Never auto-mark safe based on AI alone
    autoMarkSafe: false
  };
}

/**
 * Mark a specific safety check as verified by the donor
 * @param {Object} currentStatus - Current safety status
 * @param {string} checkName - Name of the check to mark verified
 * @returns {Object} Updated safety status
 */
function markCheckVerified(currentStatus, checkName) {
  const validChecks = ['visualInspection', 'temperatureCheck', 'packagingCheck'];

  if (!validChecks.includes(checkName)) {
    throw new Error(`Invalid safety check: ${checkName}`);
  }

  const updatedStatus = {
    ...currentStatus,
    [checkName]: true
  };

  // Update note status
  updatedStatus.notes = currentStatus.notes.map(note => {
    if (note.check === checkName) {
      return { ...note, status: 'verified' };
    }
    return note;
  });

  return updatedStatus;
}

/**
 * Check if all food safety checks are verified
 * @param {Object} safetyStatus - Current safety status
 * @returns {Object} Result indicating if verification is complete
 */
function isVerificationComplete(safetyStatus) {
  const allVerified = safetyStatus.visualInspection &&
                      safetyStatus.temperatureCheck &&
                      safetyStatus.packagingCheck;

  return {
    complete: allVerified,
    message: allVerified ?
      'All food safety checks verified. Listing can be published.' :
      'Food safety verification incomplete. All three checks (visual inspection, temperature, packaging) must be verified before publishing.',
    requiresAdditionalChecks: !allVerified ? 3 - (safetyStatus.visualInspection + safetyStatus.temperatureCheck + safetyStatus.packagingCheck) : 0
  };
}

module.exports = {
  performFoodSafetyVerification,
  markCheckVerified,
  isVerificationComplete
};