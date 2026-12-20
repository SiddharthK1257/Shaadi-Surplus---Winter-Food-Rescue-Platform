import { useState, useEffect, useCallback } from 'react';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import { API_CONFIG } from '../config/apiConfig';
import StatusBadge from '../components/StatusBadge';
import WinterDashboardHeader from '../components/WinterDashboardHeader';

export const VolunteerDashboard = () => {
  const { user } = useAuth();
  const [listings, setListings] = useState([]);
  const [activeClaims, setActiveClaims] = useState([]);
  const [completedPickups, setCompletedPickups] = useState([]);
  const [myCollections, setMyCollections] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchVolunteerData = useCallback(async () => {
    setLoading(true);
    try {
      const headers = {
        Authorization: `Bearer ${localStorage.getItem('authToken')}`,
      };
      const [res1, res2, res3, res4] = await Promise.all([
        fetch(`${API_CONFIG.baseURL}/claims/volunteer/available`, { headers }),
        fetch(`${API_CONFIG.baseURL}/claims/volunteer/active`, { headers }),
        fetch(`${API_CONFIG.baseURL}/claims/volunteer/completed`, { headers }),
        fetch(`${API_CONFIG.baseURL}/claims/volunteer/collections`, { headers }),
      ]);
      const [data1, data2, data3, data4] = await Promise.all([
        res1.json(),
        res2.json(),
        res3.json(),
        res4.json(),
      ]);

      if (data1.success) setListings(data1.available || []);
      if (data2.success) setActiveClaims(data2.active || []);
      if (data3.success) setCompletedPickups(data3.completed || []);
      if (data4.success) setMyCollections(data4.collections || []);
    } catch (err) {
      console.error('Error fetching volunteer data:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchVolunteerData();
  }, [user?.userId, fetchVolunteerData]);

  const handleClaim = async (listingId) => {
    try {
      const res = await fetch(`${API_CONFIG.baseURL}/claims`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localStorage.getItem('authToken')}`,
        },
        body: JSON.stringify({ listingId, volunteerId: user?.userId || user?.id }),
      });
      const data = await res.json();
      if (data.success) {
        toast.success('Donation claimed for pickup!');
        fetchVolunteerData();
      } else {
        toast.error(data.error || 'Failed to claim');
      }
    } catch (err) {
      toast.error('Network error. Please try again.');
    }
  };

  const confirmCollection = async (claimId) => {
    try {
      const res = await fetch(`${API_CONFIG.baseURL}/claims/${claimId}/confirm`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localStorage.getItem('authToken')}`,
        },
      });
      const data = await res.json();
      if (data.success) {
        toast.success('Collection confirmed!');
        fetchVolunteerData();
      } else {
        toast.error(data.error || 'Failed to confirm collection');
      }
    } catch (err) {
      toast.error('Network error. Please try again.');
    }
  };

  const markDeliveryCompleted = async (claimId) => {
    try {
      const res = await fetch(`${API_CONFIG.baseURL}/claims/${claimId}/complete`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localStorage.getItem('authToken')}`,
        },
      });
      const data = await res.json();
      if (data.success) {
        toast.success('Delivery marked as completed!');
        fetchVolunteerData();
      } else {
        toast.error(data.error || 'Failed to mark delivery complete');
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
        <div className="alert alert-loading">Loading volunteer dashboard...</div>
      </div>
    );
  }

  return (
    <div className="py-12 px-6">
      <div className="max-w-7xl mx-auto">
        <WinterDashboardHeader
          title="Volunteer Dashboard"
          subtitle="Coordinate safe food pickups and winter deliveries to shelters and communities"
          badge="Winter Warmth • Volunteer Dispatch"
          rightSlot={
            user && (
              <div className="px-4 py-2.5 rounded-xl bg-white/15 border border-sky-200/30 text-sm text-white">
                Completed Deliveries:{' '}
                <span className="font-bold text-teal-200">{completedPickups.length}</span>
              </div>
            )
          }
        />

        {/* Available Donations */}
        <div className="mb-8">
          <h3 className="text-xl font-medium text-gray-900 mb-4">Available Donations</h3>
          {listings.length === 0 ? (
            <p className="text-gray-500">No available donations at this time.</p>
          ) : (
            <ul className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {listings.map((listing) => (
                <li key={listing.listingId} className="glass-card p-5 rounded-xl bg-white">
                  <div className="flex items-center justify-between mb-2">
                    <span className={listing.foodType === 'VEG' ? 'badge-veg' : 'badge-non-veg'}>
                      {listing.foodType}
                    </span>
                    <StatusBadge status={listing.status} size="sm" />
                  </div>
                  <h4 className="font-semibold text-gray-900 mb-1">{listing.foodName}</h4>
                  <p className="text-sm text-gray-500">{listing.servings} servings</p>
                  <p className="text-xs text-gray-500 mt-1">
                    Location: {listing.pickupLocation || 'Not specified'}
                  </p>
                  <p className="text-xs text-gray-500 mt-1">
                    Expires: {formatDeadline(listing.safePickupDeadline)}
                  </p>
                  <button
                    onClick={() => handleClaim(listing.listingId)}
                    className="mt-4 w-full px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 transition-colors"
                  >
                    Claim Pickup
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Active Claims */}
        <div className="mb-8">
          <h3 className="text-xl font-medium text-gray-900 mb-4">Active Claims</h3>
          {activeClaims.length === 0 ? (
            <p className="text-gray-500">No active claims.</p>
          ) : (
            <ul className="space-y-3">
              {activeClaims.map((claim) => (
                <li key={claim.claimId} className="glass-card p-4 rounded-xl bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h4 className="font-medium text-gray-900">
                      {claim.listing?.foodName || claim.listingName}
                    </h4>
                    <p className="text-sm text-gray-500">
                      Deadline: {formatDeadline(claim.listing?.safePickupDeadline || claim.safePickupDeadline)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={claim.claimStatus} size="sm" />
                    {claim.claimStatus === 'PENDING' && (
                      <button
                        onClick={() => confirmCollection(claim.claimId)}
                        className="px-3 py-1.5 rounded text-xs bg-blue-600 text-white hover:bg-blue-700"
                      >
                        Confirm Collection
                      </button>
                    )}
                    {claim.claimStatus === 'CONFIRMED' && (
                      <button
                        onClick={() => markDeliveryCompleted(claim.claimId)}
                        className="px-3 py-1.5 rounded text-xs bg-green-600 text-white hover:bg-green-700"
                      >
                        Mark Delivery Complete
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Completed Pickups & Collections */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <h3 className="text-xl font-medium text-gray-900 mb-4">Completed Pickups</h3>
            {completedPickups.length === 0 ? (
              <p className="text-gray-500">No completed pickups yet.</p>
            ) : (
              <ul className="space-y-3">
                {completedPickups.map((claim) => (
                  <li key={claim.claimId} className="glass-card p-4 rounded-xl bg-white flex justify-between items-center">
                    <div>
                      <h4 className="font-medium text-gray-900">
                        {claim.listing?.foodName || claim.listingName}
                      </h4>
                      <p className="text-xs text-gray-500">
                        {claim.completedAt ? new Date(claim.completedAt).toLocaleDateString() : ''}
                      </p>
                    </div>
                    <span className="text-xs text-green-600 font-medium">✓ Completed</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div>
            <h3 className="text-xl font-medium text-gray-900 mb-4">My Collections</h3>
            {myCollections.length === 0 ? (
              <p className="text-gray-500">No collections yet.</p>
            ) : (
              <ul className="space-y-3">
                {myCollections.map((claim) => (
                  <li key={claim.claimId} className="glass-card p-4 rounded-xl bg-white flex justify-between items-center">
                    <div>
                      <h4 className="font-medium text-gray-900">
                        {claim.listing?.foodName || claim.listingName}
                      </h4>
                      <p className="text-xs text-gray-500">
                        {claim.confirmedAt ? new Date(claim.confirmedAt).toLocaleDateString() : ''}
                      </p>
                    </div>
                    <span className="text-xs text-green-600 font-medium">✓ Collected</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default VolunteerDashboard;
