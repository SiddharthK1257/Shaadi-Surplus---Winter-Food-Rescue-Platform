import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import { API_CONFIG } from '../config/apiConfig';

const toDateTimeLocal = (value) => {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

export const PostListing = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [formData, setFormData] = useState({
    foodName: '',
    foodType: '',
    servings: '',
    quantity: '',
    pickupLocation: '',
    safePickupDeadline: '',
    storageConditions: '',
    eventType: 'Other',
    campaignType: 'General Donation',
    preparationDateTime: '',
    pickupUrgency: 'Low',
    missingFields: [],
    rawInput: '',
    aiExtracted: false,
  });

  const [safetyChecks, setSafetyChecks] = useState({
    visualInspection: false,
    temperatureCheck: false,
    packagingCheck: false,
  });

  const [extracting, setExtracting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleRawInputChange = (e) => {
    setFormData((prev) => ({
      ...prev,
      rawInput: e.target.value,
    }));
  };

  const extractAI = async () => {
    const rawInput = formData.rawInput.trim();
    if (!rawInput) return;

    setError('');
    setExtracting(true);
    try {
      const res = await fetch(`${API_CONFIG.baseURL}/listings/ai-extract`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localStorage.getItem('authToken')}`,
        },
        body: JSON.stringify({ rawInput }),
      });
      const data = await res.json();
      if (data.success) {
        setFormData((prev) => ({
          ...prev,
          foodName: data.foodName || prev.foodName,
          foodType: data.foodType || prev.foodType,
          eventType: data.eventType || prev.eventType || 'Other',
          servings: data.estimatedServings || data.totalServings || prev.servings,
          quantity: data.quantity || prev.quantity,
          pickupLocation: data.pickupLocation || prev.pickupLocation,
          safePickupDeadline:
            toDateTimeLocal(data.availabilityDeadline || data.safePickupDeadline) ||
            prev.safePickupDeadline,
          storageConditions: data.storageInformation || data.storageConditions || prev.storageConditions,
          preparationDateTime: data.preparationDateTime || prev.preparationDateTime,
          pickupUrgency: data.pickupUrgency || prev.pickupUrgency,
          missingFields: data.missingFields || [],
          aiExtracted: true,
        }));
        toast.success('AI extracted food details. Please verify all fields & safety checks. NOTE: Never mark as safe automatically.');
      } else {
        setError(data.error || 'AI extraction failed');
      }
    } catch (err) {
      console.error('AI extraction error:', err);
      setError('Network error during AI extraction');
    } finally {
      setExtracting(false);
    }
  };

  const handleFieldChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const allSafetyChecked =
    safetyChecks.visualInspection &&
    safetyChecks.temperatureCheck &&
    safetyChecks.packagingCheck;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!formData.foodName || !formData.foodType || !formData.servings || !formData.safePickupDeadline || !formData.pickupLocation) {
      setError('Please complete Food Name, Food Type, Servings, Pickup Location, and Safe Pickup Deadline.');
      return;
    }

    if (!allSafetyChecked) {
      setError('Please confirm all three food safety verification checks before publishing.');
      return;
    }

    setSubmitting(true);
    try {
      const listingData = {
        foodName: formData.foodName,
        foodType: formData.foodType,
        servings: parseInt(formData.servings, 10) || 0,
        quantity: formData.quantity || `${formData.servings} servings`,
        pickupLocation: formData.pickupLocation,
        safePickupDeadline: new Date(formData.safePickupDeadline).toISOString(),
        storageConditions: formData.storageConditions,
        eventType: formData.eventType,
        campaignType: formData.campaignType,
        preparationDateTime: formData.preparationDateTime || null,
        pickupUrgency: formData.pickupUrgency,
        donorId: user?.userId || user?.id,
        donorName: user?.fullName,
        safetyVerification: {
          ...safetyChecks,
          verifiedAt: new Date().toISOString(),
          verifiedBy: user?.userId || user?.id || 'donor',
        },
      };

      const res = await fetch(`${API_CONFIG.baseURL}/listings`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localStorage.getItem('authToken')}`,
        },
        body: JSON.stringify(listingData),
      });
      const data = await res.json();
      if (data.success) {
        toast.success('Food listing published successfully!');
        navigate('/donor/dashboard');
      } else {
        setError(data.error || data.details || 'Failed to create listing');
      }
    } catch (err) {
      setError('Network error. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="py-12 px-6">
      <div className="max-w-2xl mx-auto">
        <h2 className="text-2xl font-bold text-gray-900 mb-6">
          {formData.aiExtracted ? 'Review AI Extraction & Verify Safety' : 'Post Surplus Food Listing'}
        </h2>

        {error && <div className="alert alert-error text-sm">{error}</div>}

        {/* Natural Language Input Section */}
        <div className="mb-8 glass-card p-6 bg-white">
          <p className="text-sm font-medium text-gray-700 mb-2">
            Describe your surplus food in natural language (optional AI helper):
          </p>
          <textarea
            name="rawInput"
            rows={3}
            value={formData.rawInput}
            placeholder="e.g. After tonight's wedding, we have around 50 plates of vegetable biryani and 30 portions of paneer curry. The food is ready for pickup near Bhagalpur railway station."
            onChange={handleRawInputChange}
            className="w-full px-4 py-3 rounded-lg border border-gray-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-500 resize-none text-sm"
          />
          <button
            type="button"
            onClick={extractAI}
            className="mt-3 px-5 py-2.5 rounded-lg bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 transition-colors disabled:opacity-50"
            disabled={!formData.rawInput.trim() || extracting}
          >
            {extracting ? 'Extracting...' : 'Extract Details with AI'}
          </button>
        </div>

        <form onSubmit={handleSubmit} className="glass-card p-6 bg-white space-y-4">
          {formData.missingFields.length > 0 && (
            <div className="p-3 rounded-lg bg-blue-50 border border-blue-200 text-xs text-blue-900">
              <span className="font-semibold">Please review missing fields: </span>
              {formData.missingFields.map((f) => (
                <span key={f} className="inline-block mr-2 mt-1 bg-blue-100 text-blue-800 rounded px-2 py-0.5">
                  {f}
                </span>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Food Name *</label>
              <input
                type="text"
                name="foodName"
                value={formData.foodName}
                onChange={handleFieldChange}
                required
                className="input-field"
                placeholder="e.g. Vegetable Biryani & Paneer"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Food Type *</label>
              <select
                name="foodType"
                value={formData.foodType}
                onChange={handleFieldChange}
                required
                className="input-field"
              >
                <option value="">Select food type</option>
                <option value="VEG">Vegetarian</option>
                <option value="NON_VEG">Non-Vegetarian</option>
                <option value="MIXED">Mixed</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Event Type *</label>
              <select
                name="eventType"
                value={formData.eventType}
                onChange={handleFieldChange}
                required
                className="input-field"
              >
                <option value="Wedding">Wedding</option>
                <option value="Christmas">Christmas</option>
                <option value="New Year">New Year</option>
                <option value="Lohri">Lohri</option>
                <option value="Makar Sankranti">Makar Sankranti</option>
                <option value="Community Feast">Community Feast</option>
                <option value="Other">Other</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Campaign Type *</label>
              <select
                name="campaignType"
                value={formData.campaignType}
                onChange={handleFieldChange}
                required
                className="input-field"
              >
                <option value="Winter Food Rescue 2026">Winter Food Rescue 2026</option>
                <option value="General Donation">General Donation</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Total Servings *</label>
              <input
                type="number"
                name="servings"
                min="1"
                value={formData.servings}
                onChange={handleFieldChange}
                required
                className="input-field"
                placeholder="e.g. 80"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Quantity / Description</label>
              <input
                type="text"
                name="quantity"
                value={formData.quantity}
                onChange={handleFieldChange}
                className="input-field"
                placeholder="e.g. 50 plates biryani, 30 paneer"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Pickup Location *</label>
            <input
              type="text"
              name="pickupLocation"
              value={formData.pickupLocation}
              onChange={handleFieldChange}
              required
              className="input-field"
              placeholder="e.g. Grand Palace Banquet Hall, MG Road"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Safe Pickup Deadline *</label>
              <input
                type="datetime-local"
                name="safePickupDeadline"
                value={formData.safePickupDeadline}
                onChange={handleFieldChange}
                required
                className="input-field"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Storage Conditions</label>
              <input
                type="text"
                name="storageConditions"
                value={formData.storageConditions}
                onChange={handleFieldChange}
                className="input-field"
                placeholder="e.g. Refrigerated / Hot insulated"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Preparation Date & Time</label>
              <input
                type="datetime-local"
                name="preparationDateTime"
                value={formData.preparationDateTime}
                onChange={handleFieldChange}
                className="input-field"
                placeholder="e.g. 2026-12-25T18:00"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Pickup Urgency</label>
              <select
                name="pickupUrgency"
                value={formData.pickupUrgency}
                onChange={handleFieldChange}
                className="input-field"
              >
                <option value="Low">Low</option>
                <option value="Medium">Medium</option>
                <option value="High">High</option>
                <option value="Critical">Critical</option>
              </select>
            </div>
          </div>

          {/* Mandatory Food Safety Verification */}
          <div className="p-4 rounded-xl bg-yellow-50 border border-yellow-200">
            <h4 className="font-semibold text-gray-900 mb-2">Mandatory Food Safety Verification</h4>
            <p className="text-xs text-gray-700 mb-3">
              AI extraction never marks food as safe automatically. Please manually verify all three checks:
            </p>
            <div className="space-y-2 text-sm text-gray-800">
              <label className="flex items-start gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={safetyChecks.visualInspection}
                  onChange={(e) =>
                    setSafetyChecks((prev) => ({ ...prev, visualInspection: e.target.checked }))
                  }
                  className="mt-1"
                />
                <span>Food has been visually inspected and appears safe for consumption</span>
              </label>
              <label className="flex items-start gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={safetyChecks.temperatureCheck}
                  onChange={(e) =>
                    setSafetyChecks((prev) => ({ ...prev, temperatureCheck: e.target.checked }))
                  }
                  className="mt-1"
                />
                <span>Food temperature has been checked and kept within safe limits</span>
              </label>
              <label className="flex items-start gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={safetyChecks.packagingCheck}
                  onChange={(e) =>
                    setSafetyChecks((prev) => ({ ...prev, packagingCheck: e.target.checked }))
                  }
                  className="mt-1"
                />
                <span>Food is properly packaged and protected from contamination</span>
              </label>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 rounded-lg bg-accent text-white font-semibold hover:bg-accent-hover transition-colors disabled:opacity-50"
          >
            {submitting ? 'Publishing...' : 'Publish Listing'}
          </button>
        </form>
      </div>
    </div>
  );
};

export default PostListing;
