import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import { API_CONFIG } from '../config/apiConfig';
import WinterDashboardHeader from '../components/WinterDashboardHeader';

export const ShelterDashboard = () => {
  const { user } = useAuth();
  const [profile, setProfile] = useState(null);
  const [currentRequests, setCurrentRequests] = useState([]);
  const [availableDonations, setAvailableDonations] = useState([]);
  const [collectionHistory, setCollectionHistory] = useState([]);
  const [capacity, setCapacity] = useState({ daily: '', weekly: '' });
  const [foodPreferences, setFoodPreferences] = useState({ veg: true, nonVeg: true, cooked: true });
  const [loading, setLoading] = useState(true);

  const fetchShelterData = useCallback(async () => {
    setLoading(true);
    try {
      const headers = {
        Authorization: `Bearer ${localStorage.getItem('authToken')}`,
      };
      const [res1, res2, res3, res4, res5] = await Promise.all([
        fetch(`${API_CONFIG.baseURL}/shelter/profile`, { headers }),
        fetch(`${API_CONFIG.baseURL}/shelter/requests`, { headers }),
        fetch(`${API_CONFIG.baseURL}/shelter/available-donations`, { headers }),
        fetch(`${API_CONFIG.baseURL}/shelter/collection-history`, { headers }),
        fetch(`${API_CONFIG.baseURL}/shelter/capacity`, { headers }),
      ]);
      const [data1, data2, data3, data4, data5] = await Promise.all([
        res1.json(),
        res2.json(),
        res3.json(),
        res4.json(),
        res5.json(),
      ]);

      if (data1.success) setProfile(data1.profile);
      if (data2.success) setCurrentRequests(data2.requests || []);
      if (data3.success) setAvailableDonations(data3.availableDonations || []);
      if (data4.success) setCollectionHistory(data4.history || []);
      if (data5.success) {
        setCapacity(data5.capacity || { daily: '', weekly: '' });
        setFoodPreferences(data5.foodPreferences || { veg: true, nonVeg: true, cooked: true });
      }
    } catch (err) {
      console.error('Error fetching shelter data:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchShelterData();
  }, [user?.userId, fetchShelterData]);

  const updateCapacity = async () => {
    try {
      const res = await fetch(`${API_CONFIG.baseURL}/shelter/capacity`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localStorage.getItem('authToken')}`,
        },
        body: JSON.stringify({ daily: capacity.daily, weekly: capacity.weekly }),
      });
      const data = await res.json();
      if (data.success) {
        toast.success('Capacity updated successfully!');
        fetchShelterData();
      } else {
        toast.error(data.error || 'Failed to update capacity');
      }
    } catch (err) {
      toast.error('Network error. Please try again.');
    }
  };

  const updateFoodPreferences = async () => {
    try {
      const res = await fetch(`${API_CONFIG.baseURL}/shelter/food-preferences`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localStorage.getItem('authToken')}`,
        },
        body: JSON.stringify(foodPreferences),
      });
      const data = await res.json();
      if (data.success) {
        toast.success('Food preferences updated!');
        fetchShelterData();
      } else {
        toast.error(data.error || 'Failed to update food preferences');
      }
    } catch (err) {
      toast.error('Network error. Please try again.');
    }
  };

  const formatDeadline = (deadline) => {
    if (!deadline) return 'No deadline';
    const date = new Date(deadline);
    if (Number.isNaN(date.getTime())) return deadline;
    return date.toLocaleString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  if (loading) {
    return (
      <div className="py-12 px-6 max-w-7xl mx-auto">
        <div className="alert alert-loading">Loading shelter dashboard...</div>
      </div>
    );
  }

  return (
    <div className="py-12 px-6">
      <div className="max-w-7xl mx-auto">
        <WinterDashboardHeader
          title="Shelter Dashboard"
          subtitle="Manage shelter capacity, dietary preferences, and incoming food deliveries"
          badge="Winter Warmth • Shelter Hub"
        />

        {user && (
          <>
            <div className="grid md:grid-cols-2 gap-6 mb-8">
              <div className="space-y-4">
                <h3 className="text-xl font-medium text-gray-900">Shelter Profile & Capacity</h3>

                <div className="glass-card p-4 bg-white">
                  <p className="text-sm text-gray-500">Shelter Name</p>
                  <p className="font-medium text-gray-900">
                    {profile?.name || user.organizationName || user.fullName}
                  </p>
                </div>

                <div className="glass-card p-4 bg-white">
                  <p className="text-sm text-gray-500">Location</p>
                  <p className="font-medium text-gray-900">{profile?.location || 'Not specified'}</p>
                </div>

                <div className="glass-card p-4 bg-white">
                  <p className="text-sm text-gray-500">Contact</p>
                  <p className="font-medium text-gray-900">
                    {profile?.contact || user.phone || user.email}
                  </p>
                </div>

                <div className="glass-card p-4 bg-white space-y-3">
                  <p className="text-sm font-medium text-gray-700">Update Capacity</p>
                  <input
                    type="number"
                    placeholder="Daily max servings"
                    value={capacity.daily}
                    onChange={(e) => setCapacity((prev) => ({ ...prev, daily: e.target.value }))}
                    className="input-field"
                  />
                  <input
                    type="number"
                    placeholder="Weekly max servings"
                    value={capacity.weekly}
                    onChange={(e) => setCapacity((prev) => ({ ...prev, weekly: e.target.value }))}
                    className="input-field"
                  />
                  <button
                    onClick={updateCapacity}
                    className="w-full px-4 py-2 rounded-lg bg-green-600 text-white text-sm font-medium hover:bg-green-700 transition-colors"
                  >
                    Update Capacity
                  </button>
                </div>

                <div className="glass-card p-4 bg-white space-y-2">
                  <p className="text-sm font-medium text-gray-700 mb-2">Food Preferences</p>
                  <label className="flex items-center gap-2 text-sm text-gray-700">
                    <input
                      type="checkbox"
                      checked={foodPreferences.veg !== false}
                      onChange={(e) =>
                        setFoodPreferences((prev) => ({ ...prev, veg: e.target.checked }))
                      }
                    />
                    Accept Vegetarian
                  </label>
                  <label className="flex items-center gap-2 text-sm text-gray-700">
                    <input
                      type="checkbox"
                      checked={foodPreferences.nonVeg !== false}
                      onChange={(e) =>
                        setFoodPreferences((prev) => ({ ...prev, nonVeg: e.target.checked }))
                      }
                    />
                    Accept Non-Vegetarian
                  </label>
                  <label className="flex items-center gap-2 text-sm text-gray-700">
                    <input
                      type="checkbox"
                      checked={Boolean(foodPreferences.cooked)}
                      onChange={(e) =>
                        setFoodPreferences((prev) => ({ ...prev, cooked: e.target.checked }))
                      }
                    />
                    Accept Cooked Food
                  </label>
                  <button
                    onClick={updateFoodPreferences}
                    className="w-full mt-2 px-4 py-2 rounded-lg bg-green-600 text-white text-sm font-medium hover:bg-green-700 transition-colors"
                  >
                    Update Preferences
                  </button>
                </div>
              </div>

              <div className="space-y-6">
                <div>
                  <h4 className="text-xl font-medium text-gray-900 mb-3">Current Claims / Requests</h4>
                  {currentRequests.length === 0 ? (
                    <p className="text-gray-500 text-sm">No active shelter requests.</p>
                  ) : (
                    <ul className="space-y-2">
                      {currentRequests.map((req) => (
                        <li key={req.requestId || req.claimId} className="glass-card p-3 rounded-lg bg-white flex justify-between items-center">
                          <span>
                            {req.foodName || req.foodType} - {req.servings} servings
                          </span>
                          <span className="text-xs text-gray-500">{formatDeadline(req.deadline)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div>
                  <h4 className="text-xl font-medium text-gray-900 mb-3">Available Donations</h4>
                  {availableDonations.length === 0 ? (
                    <p className="text-gray-500 text-sm">No available donations at this time.</p>
                  ) : (
                    <ul className="space-y-2">
                      {availableDonations.map((donation) => (
                        <li
                          key={donation.listingId}
                          className="glass-card p-3 rounded-lg bg-white flex justify-between items-center gap-3"
                        >
                          <div>
                            <Link
                              to={`/food/${donation.listingId}`}
                              className="font-medium text-blue-600 hover:underline"
                            >
                              {donation.foodName}
                            </Link>
                            <p className="text-xs text-gray-500">
                              {donation.servings} servings • {formatDeadline(donation.safePickupDeadline)}
                            </p>
                          </div>
                          <Link
                            to={`/food/${donation.listingId}`}
                            className="px-3 py-1 rounded bg-green-600 text-white text-xs font-medium hover:bg-green-700"
                          >
                            View
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>

            <div className="mt-8">
              <h3 className="text-xl font-medium text-gray-900 mb-4">Collection History</h3>
              {collectionHistory.length === 0 ? (
                <p className="text-gray-500 text-sm">No collection history yet.</p>
              ) : (
                <ul className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {collectionHistory.map((collection) => (
                    <li
                      key={collection.requestId || collection.claimId}
                      className="glass-card p-4 rounded-xl bg-white flex justify-between items-start"
                    >
                      <div>
                        <h4 className="font-medium text-gray-900">
                          {collection.listing?.foodName || collection.listingName}
                        </h4>
                        <p className="text-sm text-gray-500">
                          {collection.completedAt
                            ? new Date(collection.completedAt).toLocaleDateString()
                            : ''}{' '}
                          • {collection.servings} servings
                        </p>
                      </div>
                      <span className="text-xs text-green-600 font-medium">✓ Completed</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default ShelterDashboard;
