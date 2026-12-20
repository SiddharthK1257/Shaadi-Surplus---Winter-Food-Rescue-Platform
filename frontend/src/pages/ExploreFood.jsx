import { useState, useEffect, useCallback } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { API_CONFIG } from '../config/apiConfig';
import StatusBadge from '../components/StatusBadge';
import WinterDashboardHeader from '../components/WinterDashboardHeader';

// Winter event types for badge display
const WINTER_EVENT_TYPES = ['Wedding', 'Christmas', 'New Year', 'Lohri', 'Makar Sankranti', 'Community Feast'];

const formatMatchDisplay = (match, rank = 1) => {
  const receiver = match.receiver || {};
  const travel = match.travelTime || {};
  return {
    rank,
    receiverName: receiver.fullName || receiver.name || 'Nearby Recipient',
    deadlineNotes: match.deadlineNotes || (match.eligible ? 'Eligible for pickup' : 'Check deadline'),
    matchScore: Math.round(match.score || 0),
    distanceKm: match.distance === Infinity || match.distance === undefined ? 'N/A' : `${match.distance} km`,
    travelTime: travel.minutes ?? 'N/A',
    travelTimeAssumption: travel.assumption || '40 km/h estimate',
    availableCapacity: receiver.maxPickupCapacity || 'N/A',
  };
};

export const ExploreFood = () => {
  const [listings, setListings] = useState([]);
  const [filteredListings, setFilteredListings] = useState([]);
  const [matches, setMatches] = useState([]);
  const [showMatches, setShowMatches] = useState(false);
  const [selectedListingName, setSelectedListingName] = useState('');
  const [loading, setLoading] = useState(true);
  const [searchParams] = useSearchParams();

  const [filters, setFilters] = useState({
    veg: searchParams.get('veg') || '',
    maxDistance: searchParams.get('maxDistance') || '',
    minServings: searchParams.get('minServings') || '',
    sortBy: searchParams.get('sortBy') || 'earliestDeadline',
    eventType: searchParams.get('eventType') || '',
    campaign: searchParams.get('campaign') || '',
  });

  const fetchListings = useCallback(async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem('authToken');
      const headers = {};
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }
      const res = await fetch(`${API_CONFIG.baseURL}/listings`, { headers });
      const data = await res.json();
      if (data.success) {
        setListings(data.listings || []);
      }
    } catch (err) {
      console.error('Error fetching listings:', err);
    } finally {
      setLoading(false);
    }
  }, []);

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

  const fetchMatches = async (listing) => {
    try {
      setShowMatches(true);
      setSelectedListingName(listing.foodName);
      const token = localStorage.getItem('authToken');
      const headers = { 'Content-Type': 'application/json' };
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }
      const res = await fetch(`${API_CONFIG.baseURL}/listings/${listing.listingId}/matches`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          listingId: listing.listingId,
          receiverRadiusKm: parseInt(filters.maxDistance, 10) || 50,
          preferredMode: 'driving',
          requireVerification: false,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setMatches(data.receivers || []);
      } else {
        setMatches([]);
      }
    } catch (err) {
      console.error('Error fetching matches:', err);
      setMatches([]);
    }
  };

  const formatDeadline = (deadline) => {
    if (!deadline) return 'No deadline';
    const date = new Date(deadline);
    if (Number.isNaN(date.getTime())) return deadline;
    return date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  useEffect(() => {
    let result = [...listings].filter((l) => l.status === 'OPEN' || l.status === 'AVAILABLE');

    if (filters.veg) {
      result = result.filter((l) => l.foodType === filters.veg);
    }

    if (filters.minServings !== '') {
      const min = parseInt(filters.minServings, 10);
      if (!Number.isNaN(min)) {
        result = result.filter((l) => parseInt(l.servings, 10) >= min);
      }
    }

    // Winter campaign filters
    if (filters.eventType) {
      result = result.filter((l) => l.eventType === filters.eventType);
    }

    if (filters.campaign) {
      result = result.filter((l) => l.campaignType === filters.campaign);
    }

    const sortBy = filters.sortBy || 'earliestDeadline';
    result.sort((a, b) => {
      if (sortBy === 'largestQuantity') {
        return parseInt(b.servings, 10) - parseInt(a.servings, 10);
      }
      const aDate = new Date(a.safePickupDeadline || 0);
      const bDate = new Date(b.safePickupDeadline || 0);
      return aDate - bDate;
    });

    setFilteredListings(result);
  }, [listings, filters]);

  return (
    <div className="py-12 px-6">
      <div className="max-w-7xl mx-auto">
        <WinterDashboardHeader
          title="Explore Available Food"
          subtitle="Browse verified surplus food donations from winter celebrations near you"
          badge="Winter Food Rescue Marketplace"
          rightSlot={
            <button
              onClick={fetchListings}
              className="px-4 py-2 rounded-lg bg-white text-sky-900 text-sm font-semibold hover:bg-sky-50 transition-colors"
            >
              Refresh
            </button>
          }
        />

        {/* Filters */}
        <div className="mb-6 rounded-xl border border-gray-200 p-4 bg-white">
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Dietary Type</label>
              <select
                name="veg"
                value={filters.veg}
                onChange={handleFilterChange}
                className="w-full px-3 py-2 rounded-lg border border-gray-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-500"
              >
                <option value="">All</option>
                <option value="VEG">Vegetarian Only</option>
                <option value="NON_VEG">Non-Vegetarian</option>
                <option value="MIXED">Mixed</option>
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

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Min Servings</label>
              <input
                type="number"
                name="minServings"
                value={filters.minServings}
                onChange={handleFilterChange}
                className="w-full px-3 py-2 rounded-lg border border-gray-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-500"
                placeholder="10"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Sort By</label>
              <select
                name="sortBy"
                value={filters.sortBy}
                onChange={handleFilterChange}
                className="w-full px-3 py-2 rounded-lg border border-gray-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-500"
              >
                <option value="earliestDeadline">Earliest Deadline First</option>
                <option value="nearest">Nearest First</option>
                <option value="largestQuantity">Largest Quantity First</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Winter Event</label>
              <select
                name="eventType"
                value={filters.eventType}
                onChange={handleFilterChange}
                className="w-full px-3 py-2 rounded-lg border border-gray-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-500"
              >
                <option value="">All Events</option>
                <option value="Wedding">Wedding Surplus</option>
                <option value="Christmas">Christmas</option>
                <option value="New Year">New Year</option>
                <option value="Lohri">Lohri</option>
                <option value="Makar Sankranti">Makar Sankranti</option>
                <option value="Community Feast">Community Feast</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Campaign</label>
              <select
                name="campaign"
                value={filters.campaign}
                onChange={handleFilterChange}
                className="w-full px-3 py-2 rounded-lg border border-gray-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-500"
              >
                <option value="">All Campaigns</option>
                <option value="Winter Food Rescue 2026">Winter Food Rescue 2026</option>
                <option value="General Donation">General Donation</option>
              </select>
            </div>
          </div>
        </div>

        {/* Listings Results */}
        {loading ? (
          <div className="alert alert-loading text-center">Loading food listings...</div>
        ) : filteredListings.length === 0 ? (
          <div className="alert alert-info text-center py-8">
            No open listings found matching your criteria. Try adjusting your filters or check back soon.
          </div>
        ) : (
          <ul className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredListings.map((listing) => (
              <li
                key={listing.listingId}
                className="glass-card p-6 rounded-xl bg-white border border-gray-200 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <span className={listing.foodType === 'VEG' ? 'badge-veg' : 'badge-non-veg'}>
                      {listing.foodType}
                    </span>
                    <StatusBadge status={listing.status} size="sm" />
                  </div>
                  <h3 className="text-lg font-semibold text-gray-900 mb-2">{listing.foodName}</h3>
                  <p className="text-sm text-gray-600 mb-1">
                    {listing.servings} servings • {listing.pickupLocation || 'Location on request'}
                  </p>
                  <p className="text-sm text-gray-500 mb-3">
                    Collect before: {formatDeadline(listing.safePickupDeadline)}
                  </p>
                  {listing.description && (
                    <p className="text-xs text-gray-500 line-clamp-2 mb-4">{listing.description}</p>
                  )}
                  {/* Winter Food Rescue Badge */}
                  {WINTER_EVENT_TYPES.includes(listing.eventType) && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-sky-100 text-sky-800 mb-3">
                      ❄ Winter Rescue
                    </span>
                  )}
                </div>

                <div className="flex gap-2 mt-4">
                  <Link
                    to={`/food/${listing.listingId}`}
                    className="flex-1 text-center px-4 py-2.5 rounded-lg bg-green-600 text-white text-sm font-medium hover:bg-green-700 transition-colors"
                  >
                    View & Claim
                  </Link>
                  <button
                    type="button"
                    onClick={() => fetchMatches(listing)}
                    className="px-4 py-2.5 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 transition-colors"
                  >
                    Matches
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}

        {/* Match Results */}
        {showMatches && (
          <div className="mt-8 p-6 rounded-xl bg-blue-50 border border-blue-200">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-xl font-bold text-blue-900">
                Best Matches for {selectedListingName}
              </h3>
              <button
                onClick={() => setShowMatches(false)}
                className="px-3 py-1 rounded bg-white text-gray-700 text-sm border border-gray-200 hover:bg-gray-100"
              >
                Close
              </button>
            </div>
            {matches.length === 0 ? (
              <p className="text-sm text-gray-700">
                No eligible recipients found within the configured radius and deadline.
              </p>
            ) : (
              <ol className="space-y-3">
                {matches.map((match, index) => {
                  const formatted = formatMatchDisplay(match, index + 1);
                  return (
                    <li
                      key={match.receiver?.receiverId || match.receiver?.userId || index}
                      className="glass-card p-4 rounded-lg bg-white border border-blue-200"
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div>
                          <h4 className="font-medium text-gray-900">{formatted.receiverName}</h4>
                          <p className="text-xs text-gray-500">{formatted.deadlineNotes}</p>
                        </div>
                        <div className="text-right text-xs text-gray-600">
                          <div className="font-semibold text-blue-700">
                            Score: {formatted.matchScore}/100
                          </div>
                          <div>Distance: {formatted.distanceKm}</div>
                          <div>
                            ETA: {formatted.travelTime} min
                          </div>
                          <div>Capacity: {formatted.availableCapacity}</div>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default ExploreFood;