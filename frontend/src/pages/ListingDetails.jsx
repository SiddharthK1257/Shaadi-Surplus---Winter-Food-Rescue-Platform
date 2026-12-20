import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import { API_CONFIG } from '../config/apiConfig';
import StatusBadge from '../components/StatusBadge';

export const ListingDetails = () => {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [claiming, setClaiming] = useState(false);
  const [listing, setListing] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const fetchListing = async () => {
      try {
        const token = localStorage.getItem('authToken');
        const headers = token ? { Authorization: `Bearer ${token}` } : {};
        const res = await fetch(`${API_CONFIG.baseURL}/listings/${id}`, { headers });
        const data = await res.json();
        if (data.success) {
          setListing(data.listing);
        } else {
          setError(data.error || 'Listing not found');
        }
      } catch (err) {
        setError('Failed to fetch listing');
      } finally {
        setLoading(false);
      }
    };
    fetchListing();
  }, [id]);

  const canClaim =
    user &&
    ['RECEIVER', 'VOLUNTEER', 'SHELTER', 'NGO'].includes(user.role) &&
    listing &&
    (listing.status === 'OPEN' || listing.status === 'AVAILABLE');

  const handleClaim = async () => {
    if (!user) {
      navigate(`/auth?redirect=${encodeURIComponent(`/listing/${id}`)}`);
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
        toast.success('Listing claimed successfully!');
        navigate('/receiver/claims');
      } else {
        toast.error(data.error || 'Failed to claim listing');
      }
    } catch (err) {
      toast.error('Network error while claiming listing');
    } finally {
      setClaiming(false);
    }
  };

  if (loading) {
    return (
      <div className="py-12 px-6 max-w-3xl mx-auto">
        <div className="alert alert-loading">Loading listing details...</div>
      </div>
    );
  }

  if (error || !listing) {
    return (
      <div className="py-12 px-6 max-w-3xl mx-auto">
        <div className="alert alert-error">{error || 'Listing not found.'}</div>
        <button
          onClick={() => navigate('/explore-food')}
          className="mt-4 px-4 py-2 bg-gray-200 rounded-lg"
        >
          Back to Explore Food
        </button>
      </div>
    );
  }

  return (
    <div className="py-12 px-6">
      <div className="max-w-3xl mx-auto glass-card p-8 bg-white">
        <div className="flex items-center justify-between gap-4 mb-6">
          <h2 className="text-2xl font-bold text-gray-900">{listing.foodName}</h2>
          <StatusBadge status={listing.status} />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
          <div>
            <p className="text-sm text-gray-500">Food Type</p>
            <p className="font-medium">{listing.foodType}</p>
          </div>
          <div>
            <p className="text-sm text-gray-500">Total Servings</p>
            <p className="font-medium">{listing.servings}</p>
          </div>
          <div>
            <p className="text-sm text-gray-500">Pickup Location</p>
            <p className="font-medium">{listing.pickupLocation || 'Not specified'}</p>
          </div>
          <div>
            <p className="text-sm text-gray-500">Safe Pickup Deadline</p>
            <p className="font-medium">
              {new Date(listing.safePickupDeadline).toLocaleString()}
            </p>
          </div>
        </div>

        <div className="mb-6">
          <p className="text-sm text-gray-500">Storage Conditions</p>
          <p className="font-medium mt-1">{listing.storageConditions || 'Not specified'}</p>
        </div>

        {canClaim && (
          <button
            onClick={handleClaim}
            disabled={claiming}
            className="w-full px-6 py-3 rounded-full bg-green-600 text-white font-medium hover:bg-green-700 transition-colors disabled:opacity-50"
          >
            {claiming ? 'Claiming...' : 'Claim This Listing'}
          </button>
        )}
      </div>
    </div>
  );
};

export default ListingDetails;
