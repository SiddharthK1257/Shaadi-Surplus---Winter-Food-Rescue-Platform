import { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import { API_CONFIG } from '../config/apiConfig';
import StatusBadge from '../components/StatusBadge';

export const FoodDetails = () => {
  const { user } = useAuth();
  const [listing, setListing] = useState(null);
  const [safetyStatus, setSafetyStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [claiming, setClaiming] = useState(false);
  const navigate = useNavigate();
  const { id } = useParams();

  useEffect(() => {
    const token = localStorage.getItem('authToken');
    const headers = token ? { Authorization: `Bearer ${token}` } : {};
    fetch(`${API_CONFIG.baseURL}/listings/${id}`, { headers })
      .then((res) => res.json())
      .then((data) => {
        if (data.success) {
          setListing(data.listing);
          setSafetyStatus(data.safetyStatus || data.listing?.safetyStatus || null);
        }
      })
      .catch((err) => console.error('Fetch listing error:', err))
      .finally(() => setLoading(false));
  }, [id]);

  const canClaimRole =
    user && ['RECEIVER', 'VOLUNTEER', 'SHELTER', 'NGO', 'ADMIN'].includes(user.role);

  const handleClaim = async () => {
    if (!user) {
      navigate(`/auth?redirect=${encodeURIComponent(`/food/${id}`)}`);
      return;
    }

    setClaiming(true);
    try {
      const res = await fetch(`${API_CONFIG.baseURL}/claims`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localStorage.getItem('authToken')}`,
        },
        body: JSON.stringify({ listingId: id }),
      });
      const data = await res.json();
      if (data.success) {
        toast.success('Food claimed successfully!');
        navigate('/receiver/claims');
      } else {
        toast.error(data.error || 'Failed to claim listing');
      }
    } catch (err) {
      console.error('Claim error:', err);
      toast.error('Network error. Please try again.');
    } finally {
      setClaiming(false);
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
      <div className="py-12 px-6 max-w-5xl mx-auto">
        <div className="alert alert-loading">Loading food details...</div>
      </div>
    );
  }

  if (!listing) {
    return (
      <div className="py-12 px-6 max-w-5xl mx-auto">
        <div className="alert alert-error">Food listing not found.</div>
        <Link to="/explore-food" className="text-blue-600 hover:underline">
          ← Back to Explore Food
        </Link>
      </div>
    );
  }

  const isClaimable =
    (listing.status === 'OPEN' || listing.status === 'AVAILABLE') && !listing.claimedBy;

  return (
    <div className="py-12 px-6">
      <div className="max-w-5xl mx-auto">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
          <h2 className="text-3xl font-bold text-gray-900">{listing.foodName}</h2>
          <StatusBadge status={listing.status} size="lg" />
        </div>

        <div className="grid md:grid-cols-2 gap-6 mb-8">
          <div className="space-y-4">
            <h3 className="text-xl font-medium text-gray-900">Food Information</h3>

            <div className="glass-card p-4 bg-white">
              <p className="text-sm text-gray-500 mb-1">Food Type</p>
              <span className={listing.foodType === 'VEG' ? 'badge-veg' : 'badge-non-veg'}>
                {listing.foodType}
              </span>
            </div>

            <div className="glass-card p-4 bg-white">
              <p className="text-sm text-gray-500 mb-1">Estimated Servings</p>
              <p className="font-medium text-gray-900">{listing.servings} servings</p>
            </div>

            <div className="glass-card p-4 bg-white">
              <p className="text-sm text-gray-500 mb-1">Description</p>
              <p className="text-gray-700 whitespace-pre-line">
                {listing.description || listing.quantity || 'No description provided'}
              </p>
            </div>
          </div>

          <div className="space-y-4">
            <h3 className="text-xl font-medium text-gray-900">Pickup & Safety</h3>

            <div className="glass-card p-4 bg-white">
              <p className="text-sm text-gray-500 mb-1">Pickup Location</p>
              <p className="font-medium text-gray-900">
                {listing.pickupLocation || listing.pickupAddress || 'Not specified'}
              </p>
            </div>

            <div className="glass-card p-4 bg-white">
              <p className="text-sm text-gray-500 mb-1">Collection Deadline</p>
              <p className="font-medium text-accent">
                {formatDeadline(listing.safePickupDeadline)}
              </p>
            </div>

            <div className="glass-card p-4 bg-white">
              <p className="text-sm text-gray-500 mb-1">Storage Conditions</p>
              <p className="text-gray-700">{listing.storageConditions || 'Not specified'}</p>
            </div>

            <div className="glass-card p-4 bg-white">
              <p className="text-sm text-gray-500 mb-2">Food Safety Verification</p>
              {safetyStatus ? (
                <div className="flex flex-wrap gap-2 text-xs">
                  <span className={safetyStatus.visualInspection ? 'badge-veg' : 'badge-non-veg'}>
                    Visual: {safetyStatus.visualInspection ? 'Verified' : 'Pending'}
                  </span>
                  <span className={safetyStatus.temperatureCheck ? 'badge-veg' : 'badge-non-veg'}>
                    Temp: {safetyStatus.temperatureCheck ? 'Verified' : 'Pending'}
                  </span>
                  <span className={safetyStatus.packagingCheck ? 'badge-veg' : 'badge-non-veg'}>
                    Packaging: {safetyStatus.packagingCheck ? 'Verified' : 'Pending'}
                  </span>
                </div>
              ) : (
                <p className="text-xs text-gray-500">Not yet verified</p>
              )}
            </div>

            {listing.donorName && (
              <div className="glass-card p-4 bg-white">
                <p className="text-sm text-gray-500 mb-1">Donor</p>
                <p className="font-medium text-gray-900">{listing.donorName}</p>
              </div>
            )}

            {isClaimable && (
              <div className="pt-2">
                {!user ? (
                  <button
                    onClick={handleClaim}
                    className="w-full px-8 py-3 rounded-full bg-green-600 text-white font-semibold hover:bg-green-700 transition-colors"
                  >
                    Sign In to Claim Food
                  </button>
                ) : (
                  <button
                    onClick={handleClaim}
                    disabled={!canClaimRole || claiming}
                    className="w-full px-8 py-3 rounded-full bg-green-600 text-white font-semibold hover:bg-green-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {claiming
                      ? 'Claiming...'
                      : canClaimRole
                        ? 'Claim Food'
                        : 'Receivers / Volunteers / Shelters can claim'}
                  </button>
                )}
              </div>
            )}

            {listing.claimedBy && (
              <p className="text-sm text-blue-600 font-medium">
                This listing has already been claimed.
              </p>
            )}
          </div>
        </div>

        <Link
          to="/explore-food"
          className="inline-block px-4 py-2 rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-100 transition-colors"
        >
          ← Back to Explore Food
        </Link>
      </div>
    </div>
  );
};

export default FoodDetails;
