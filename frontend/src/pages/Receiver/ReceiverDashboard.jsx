import { useState, useEffect, useCallback } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { API_CONFIG } from '../../config/apiConfig';
import StatusBadge from '../../components/StatusBadge';
import WinterDashboardHeader from '../../components/WinterDashboardHeader';

export const ReceiverDashboard = () => {
  const [listings, setListings] = useState([]);
  const [filters, setFilters] = useState({ veg: '', maxDistance: '' });
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  const fetchListings = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_CONFIG.baseURL}/claims/matches`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localStorage.getItem('authToken')}`,
        },
        body: JSON.stringify({
          veg: filters.veg || undefined,
          maxDistance: filters.maxDistance || undefined,
          receiverRadiusKm: parseInt(filters.maxDistance, 10) || 50,
          preferredMode: 'driving',
          requireVerification: true,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setListings(data.receivers || data.listings || []);
      }
    } catch (err) {
      console.error('Error fetching listings:', err);
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    fetchListings();
  }, [fetchListings]);

  const handleFilterChange = (e) => {
    const { name, value } = e.target;
    setFilters((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  return (
    <div className="py-12 px-6">
      <div className="max-w-7xl mx-auto">
        <WinterDashboardHeader
          title="Nearby Available Listings"
          subtitle="Discover verified surplus meals ready for collection in your area"
          badge="Winter Warmth • Receiver Portal"
          rightSlot={
            <Link
              to="/receiver/claims"
              className="inline-block px-5 py-2.5 rounded-lg bg-white text-sky-900 text-sm font-semibold hover:bg-sky-50 transition-colors shadow-sm"
            >
              View My Claims
            </Link>
          }
        />

        <div className="mb-6 rounded-xl border border-gray-200 p-4 bg-white">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Veg Only</label>
              <select
                name="veg"
                value={filters.veg}
                onChange={handleFilterChange}
                className="w-full px-3 py-2 rounded-lg border border-gray-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-500"
              >
                <option value="">All</option>
                <option value="VEG">Vegetarian</option>
                <option value="NON_VEG">Non-Vegetarian</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Max Distance (km)</label>
              <input
                type="number"
                name="maxDistance"
                value={filters.maxDistance}
                onChange={handleFilterChange}
                className="w-full px-3 py-2 rounded-lg border border-gray-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-500"
                placeholder="50"
              />
            </div>
          </div>
        </div>

        {loading && <div className="alert alert-loading">Loading listings...</div>}

        {!loading && listings.length === 0 && (
          <div className="alert alert-info">
            No open listings found matching your criteria. Try adjusting your filters.
          </div>
        )}

        <ul className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {listings.map((listing) => (
            <li
              key={listing.listingId}
              className="glass-card p-6 rounded-xl bg-white flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between mb-3">
                  <span className={listing.foodType === 'VEG' ? 'badge-veg' : 'badge-non-veg'}>
                    {listing.foodType}
                  </span>
                  <StatusBadge status={listing.status} size="sm" />
                </div>
                <h3 className="font-semibold text-gray-900 mb-2">{listing.foodName}</h3>
                <p className="text-sm text-gray-500 mb-1">
                  {listing.distance && listing.distance !== 'N/A'
                    ? `${listing.distance} km away • ${listing.travelTime} min`
                    : listing.pickupLocation || 'Pickup location available'}
                </p>
                <p className="text-sm text-gray-500 mb-1">{listing.servings} servings</p>
                <p className="text-xs text-gray-500">
                  Expires: {new Date(listing.safePickupDeadline).toLocaleString()}
                </p>
              </div>
              <div className="mt-4">
                <button
                  onClick={() => navigate(`/food/${listing.listingId}`)}
                  className="w-full px-6 py-2.5 rounded-lg bg-blue-600 text-white font-medium hover:bg-blue-700 transition-colors"
                >
                  View Details & Claim
                </button>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
};

export default ReceiverDashboard;
