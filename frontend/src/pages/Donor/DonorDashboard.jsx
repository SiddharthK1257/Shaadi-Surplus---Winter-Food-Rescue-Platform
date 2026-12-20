import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';
import { API_CONFIG } from '../../config/apiConfig';
import StatusBadge from '../../components/StatusBadge';
import WinterDashboardHeader from '../../components/WinterDashboardHeader';

export const DonorDashboard = () => {
  const { user } = useAuth();
  const [listings, setListings] = useState([]);
  const [claims, setClaims] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchDonorData = useCallback(async () => {
    setLoading(true);
    try {
      const headers = {
        Authorization: `Bearer ${localStorage.getItem('authToken')}`,
      };
      const [listingsRes, claimsRes] = await Promise.all([
        fetch(`${API_CONFIG.baseURL}/listings?scope=mine`, { headers }),
        fetch(`${API_CONFIG.baseURL}/claims`, { headers }),
      ]);
      const listingsData = await listingsRes.json();
      const claimsData = await claimsRes.json();
      if (listingsData.success) setListings(listingsData.listings || []);
      if (claimsData.success) setClaims(claimsData.claims || []);
    } catch (err) {
      console.error('Donor dashboard fetch error:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDonorData();
  }, [fetchDonorData]);

  const handleConfirmClaim = async (claimId) => {
    try {
      const res = await fetch(`${API_CONFIG.baseURL}/claims/${claimId}/confirm`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localStorage.getItem('authToken')}`,
        },
      });
      const data = await res.json();
      if (data.success) {
        toast.success('Pickup confirmed!');
        fetchDonorData();
      } else {
        toast.error(data.error || 'Could not confirm claim');
      }
    } catch (err) {
      toast.error('Network error confirming claim');
    }
  };

  if (!user || (user.role !== 'DONOR' && user.role !== 'ADMIN')) {
    return (
      <div className="py-12 px-6 max-w-4xl mx-auto">
        <div className="alert alert-error">Access denied. Donor role required.</div>
      </div>
    );
  }

  const openCount = listings.filter((l) => l.status === 'OPEN').length;
  const claimedCount = listings.filter((l) => l.status === 'CLAIMED').length;
  const completedCount = listings.filter((l) => l.status === 'COMPLETED').length;

  return (
    <div className="py-12 px-6">
      <div className="max-w-7xl mx-auto">
        <WinterDashboardHeader
          title="Donor Dashboard"
          subtitle="Manage your surplus food listings and incoming winter pickup confirmations"
          badge="Winter Warmth • Donor Portal"
          rightSlot={
            <Link
              to="/donor/post-listing"
              className="inline-block px-6 py-3 rounded-lg bg-white text-sky-900 font-semibold hover:bg-sky-50 transition-colors shadow-sm text-center"
            >
              + Post Surplus Food
            </Link>
          }
        />

        {/* Summary Stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
          <div className="glass-card p-5 bg-white">
            <p className="text-2xl font-bold text-gray-900">{listings.length}</p>
            <p className="text-sm text-gray-500">Total Listings</p>
          </div>
          <div className="glass-card p-5 bg-white">
            <p className="text-2xl font-bold text-green-600">{openCount}</p>
            <p className="text-sm text-gray-500">Open</p>
          </div>
          <div className="glass-card p-5 bg-white">
            <p className="text-2xl font-bold text-blue-600">{claimedCount}</p>
            <p className="text-sm text-gray-500">Claimed</p>
          </div>
          <div className="glass-card p-5 bg-white">
            <p className="text-2xl font-bold text-green-700">{completedCount}</p>
            <p className="text-sm text-gray-500">Completed</p>
          </div>
        </div>

        {/* Pending Claims to Confirm */}
        {claims.filter((c) => c.claimStatus === 'PENDING').length > 0 && (
          <div className="mb-8">
            <h3 className="text-xl font-semibold text-gray-900 mb-4">Pending Pickup Confirmations</h3>
            <div className="space-y-3">
              {claims
                .filter((c) => c.claimStatus === 'PENDING')
                .map((claim) => (
                  <div
                    key={claim.claimId}
                    className="glass-card p-4 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div>
                      <h4 className="font-medium text-gray-900">{claim.listingName}</h4>
                      <p className="text-sm text-gray-500">
                        {claim.servings} servings • Claimed on{' '}
                        {new Date(claim.claimedAt || claim.createdAt).toLocaleString()}
                      </p>
                    </div>
                    <button
                      onClick={() => handleConfirmClaim(claim.claimId)}
                      className="px-4 py-2 rounded-lg bg-green-600 text-white text-sm font-medium hover:bg-green-700 transition-colors"
                    >
                      Confirm Pickup
                    </button>
                  </div>
                ))}
            </div>
          </div>
        )}

        {/* My Listings */}
        <h3 className="text-xl font-semibold text-gray-900 mb-4">My Food Listings</h3>
        {loading ? (
          <div className="alert alert-loading">Loading your listings...</div>
        ) : listings.length === 0 ? (
          <div className="glass-card p-8 bg-white text-center">
            <p className="text-gray-600 mb-4">You haven&apos;t posted any food listings yet.</p>
            <Link to="/donor/post-listing" className="btn-primary inline-block">
              Post Your First Listing
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {listings.map((listing) => (
              <div key={listing.listingId} className="glass-card p-6 bg-white flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <span className={listing.foodType === 'VEG' ? 'badge-veg' : 'badge-non-veg'}>
                      {listing.foodType}
                    </span>
                    <StatusBadge status={listing.status} size="sm" />
                  </div>
                  <h4 className="font-semibold text-gray-900 mb-1">{listing.foodName}</h4>
                  <p className="text-sm text-gray-600 mb-1">{listing.servings} servings</p>
                  <p className="text-xs text-gray-500 mb-2">Location: {listing.pickupLocation}</p>
                  <p className="text-xs text-gray-500">
                    Deadline: {new Date(listing.safePickupDeadline).toLocaleString()}
                  </p>
                </div>
                <div className="mt-4 pt-3 border-t border-gray-100">
                  <Link
                    to={`/food/${listing.listingId}`}
                    className="text-sm text-blue-600 font-medium hover:underline"
                  >
                    View Details →
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default DonorDashboard;
