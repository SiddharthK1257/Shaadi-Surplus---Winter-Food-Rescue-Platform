import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { API_CONFIG } from '../../config/apiConfig';
import StatusBadge from '../../components/StatusBadge';

export const ReceiverClaims = () => {
  const [claims, setClaims] = useState([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  const fetchClaims = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_CONFIG.baseURL}/claims`, {
        headers: {
          Authorization: `Bearer ${localStorage.getItem('authToken')}`,
        },
      });
      const data = await res.json();
      if (data.success) {
        setClaims(data.claims || []);
      }
    } catch (err) {
      console.error('Error fetching claims:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchClaims();
  }, [fetchClaims]);

  const handleComplete = async (claimId) => {
    try {
      const res = await fetch(`${API_CONFIG.baseURL}/claims/${claimId}/complete`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localStorage.getItem('authToken')}`,
        },
      });
      const data = await res.json();
      if (data.success) {
        toast.success('Pickup marked as completed!');
        fetchClaims();
      } else {
        toast.error(data.error || 'Failed to complete claim');
      }
    } catch (err) {
      toast.error('Network error completing claim');
    }
  };

  const handleCancel = async (claimId) => {
    try {
      const res = await fetch(`${API_CONFIG.baseURL}/claims/${claimId}/cancel`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localStorage.getItem('authToken')}`,
        },
        body: JSON.stringify({ reason: 'cancelledByReceiver' }),
      });
      const data = await res.json();
      if (data.success) {
        toast.success('Claim cancelled');
        fetchClaims();
      } else {
        toast.error(data.error || 'Failed to cancel claim');
      }
    } catch (err) {
      toast.error('Network error cancelling claim');
    }
  };

  return (
    <div className="py-12 px-6">
      <div className="max-w-7xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-3xl font-bold text-gray-900">My Claims</h2>
          <button
            onClick={() => navigate('/explore-food')}
            className="px-4 py-2 rounded-lg bg-accent text-white text-sm font-medium hover:bg-accent-hover"
          >
            Browse More Food
          </button>
        </div>

        {loading && <div className="alert alert-loading">Loading claims...</div>}

        {!loading && claims.length === 0 && (
          <div className="alert alert-info">
            No claims found yet. Browse Explore Food to claim an available listing.
          </div>
        )}

        <ul className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {claims.map((claim) => (
            <li key={claim.claimId} className="glass-card p-6 rounded-xl bg-white flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h3 className="font-semibold text-gray-900">{claim.listingName}</h3>
                  <StatusBadge status={claim.claimStatus} size="sm" />
                </div>
                <p className="text-sm text-gray-500 mb-1">
                  Servings: {claim.servings ?? 'N/A'}
                </p>
                <p className="text-xs text-gray-500 mb-4">
                  Claimed: {claim.createdAt ? new Date(claim.createdAt).toLocaleString() : 'N/A'}
                </p>
              </div>
              <div className="space-y-2">
                <button
                  onClick={() => navigate(`/food/${claim.listingId}`)}
                  className="w-full px-4 py-2 rounded-lg border border-gray-300 text-gray-700 text-sm font-medium hover:bg-gray-50"
                >
                  View Listing
                </button>
                {(claim.claimStatus === 'PENDING' || claim.claimStatus === 'CONFIRMED') && (
                  <div className="flex gap-2">
                    <button
                      onClick={() => handleComplete(claim.claimId)}
                      className="flex-1 px-3 py-2 rounded-lg bg-green-600 text-white text-xs font-medium hover:bg-green-700"
                    >
                      Mark Complete
                    </button>
                    <button
                      onClick={() => handleCancel(claim.claimId)}
                      className="flex-1 px-3 py-2 rounded-lg bg-red-50 text-red-600 text-xs font-medium hover:bg-red-100"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
};

export default ReceiverClaims;
