import { useState, useEffect, useCallback } from 'react';
import toast from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';
import { API_CONFIG } from '../../config/apiConfig';
import StatusBadge from '../../components/StatusBadge';
import WinterDashboardHeader from '../../components/WinterDashboardHeader';

export const AdminDashboard = () => {
  const { user } = useAuth();
  const [analytics, setAnalytics] = useState(null);
  const [users, setUsers] = useState([]);
  const [listings, setListings] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchAdminData = useCallback(async () => {
    setLoading(true);
    try {
      const headers = {
        Authorization: `Bearer ${localStorage.getItem('authToken')}`,
      };
      const [resAnalytics, resUsers, resListings] = await Promise.all([
        fetch(`${API_CONFIG.baseURL}/admin/analytics`, { headers }),
        fetch(`${API_CONFIG.baseURL}/admin/users`, { headers }),
        fetch(`${API_CONFIG.baseURL}/admin/listings`, { headers }),
      ]);
      const [dataAnalytics, dataUsers, dataListings] = await Promise.all([
        resAnalytics.json(),
        resUsers.json(),
        resListings.json(),
      ]);

      if (dataAnalytics.success) setAnalytics(dataAnalytics.analytics);
      if (dataUsers.success) setUsers(dataUsers.users || []);
      if (dataListings.success) setListings(dataListings.listings || []);
    } catch (err) {
      console.error('Admin fetch error:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAdminData();
  }, [fetchAdminData]);

  const toggleVerification = async (userId) => {
    try {
      const res = await fetch(`${API_CONFIG.baseURL}/admin/users/${userId}/verify`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localStorage.getItem('authToken')}`,
        },
      });
      const data = await res.json();
      if (data.success) {
        toast.success(data.message || 'Verification updated');
        setUsers((prev) =>
          prev.map((u) => (u.userId === userId ? { ...u, isVerified: data.user.isVerified } : u))
        );
      } else {
        toast.error(data.error || 'Failed to update verification');
      }
    } catch (err) {
      toast.error('Network error updating user verification');
    }
  };

  const moderateListing = async (listingId, status) => {
    try {
      const res = await fetch(`${API_CONFIG.baseURL}/admin/listings/${listingId}/moderate`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localStorage.getItem('authToken')}`,
        },
        body: JSON.stringify({ status }),
      });
      const data = await res.json();
      if (data.success) {
        toast.success('Listing updated');
        fetchAdminData();
      } else {
        toast.error(data.error || 'Failed to moderate listing');
      }
    } catch (err) {
      toast.error('Network error moderating listing');
    }
  };

  if (user?.role !== 'ADMIN') {
    return (
      <div className="py-12 px-6 max-w-4xl mx-auto">
        <h2 className="text-2xl font-bold text-red-600">Access Denied</h2>
        <p className="text-gray-600 mt-2">Admin role required.</p>
      </div>
    );
  }

  return (
    <div className="py-12 px-6">
      <div className="max-w-7xl mx-auto">
        <WinterDashboardHeader
          title="Admin Dashboard"
          subtitle="Monitor winter rescue operations, verify community partners, and moderate listings"
          badge="Winter Warmth • Operations Control"
        />

        {loading && <div className="alert alert-loading">Loading admin metrics...</div>}

        {analytics && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6 mb-8">
            <div className="glass-card p-6 rounded-xl bg-white">
              <p className="text-sm text-gray-500">Total Listings</p>
              <p className="text-3xl font-bold text-blue-600">{analytics.totalListings}</p>
            </div>
            <div className="glass-card p-6 rounded-xl bg-white">
              <p className="text-sm text-gray-500">Open</p>
              <p className="text-3xl font-bold text-green-600">
                {analytics.openListings ?? analytics.activeListings ?? 0}
              </p>
            </div>
            <div className="glass-card p-6 rounded-xl bg-white">
              <p className="text-sm text-gray-500">Completed</p>
              <p className="text-3xl font-bold text-purple-600">{analytics.completedListings}</p>
            </div>
            <div className="glass-card p-6 rounded-xl bg-white">
              <p className="text-sm text-gray-500">Rescued Servings</p>
              <p className="text-3xl font-bold text-orange-600">
                {analytics.totalRescuedServings ?? analytics.totalServingsRescued ?? 0}
              </p>
            </div>
          </div>
        )}

        {/* Users Management */}
        <div className="mb-8 glass-card p-6 bg-white">
          <h3 className="text-xl font-bold text-gray-900 mb-4">Users ({users.length})</h3>
          <div className="overflow-x-auto">
            <table className="min-w-full">
              <thead>
                <tr className="border-b">
                  <th className="p-3 text-left text-sm font-medium text-gray-600">Name</th>
                  <th className="p-3 text-left text-sm font-medium text-gray-600">Email</th>
                  <th className="p-3 text-left text-sm font-medium text-gray-600">Role</th>
                  <th className="p-3 text-left text-sm font-medium text-gray-600">Verified</th>
                  <th className="p-3 text-left text-sm font-medium text-gray-600">Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.userId} className="border-b hover:bg-gray-50">
                    <td className="p-3">{u.fullName}</td>
                    <td className="p-3">{u.email}</td>
                    <td className="p-3 text-sm font-medium">{u.role}</td>
                    <td className="p-3">
                      <span className={u.isVerified ? 'text-green-600 font-medium' : 'text-gray-400 font-medium'}>
                        {u.isVerified ? 'Yes' : 'No'}
                      </span>
                    </td>
                    <td className="p-3">
                      <button
                        onClick={() => toggleVerification(u.userId)}
                        className="text-blue-600 text-sm hover:underline"
                      >
                        {u.isVerified ? 'Unverify' : 'Verify'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Listings Management */}
        <div className="glass-card p-6 bg-white">
          <h3 className="text-xl font-bold text-gray-900 mb-4">Listings ({listings.length})</h3>
          <div className="overflow-x-auto">
            <table className="min-w-full">
              <thead>
                <tr className="border-b">
                  <th className="p-3 text-left text-sm font-medium text-gray-600">Food</th>
                  <th className="p-3 text-left text-sm font-medium text-gray-600">Donor</th>
                  <th className="p-3 text-left text-sm font-medium text-gray-600">Servings</th>
                  <th className="p-3 text-left text-sm font-medium text-gray-600">Status</th>
                  <th className="p-3 text-left text-sm font-medium text-gray-600">Actions</th>
                </tr>
              </thead>
              <tbody>
                {listings.map((l) => (
                  <tr key={l.listingId} className="border-b hover:bg-gray-50">
                    <td className="p-3">{l.foodName}</td>
                    <td className="p-3">{l.donorName || 'Unknown'}</td>
                    <td className="p-3">{l.servings}</td>
                    <td className="p-3">
                      <StatusBadge status={l.status} size="sm" />
                    </td>
                    <td className="p-3 space-x-3">
                      {l.status !== 'COMPLETED' && (
                        <button
                          onClick={() => moderateListing(l.listingId, 'COMPLETED')}
                          className="text-green-600 text-sm hover:underline"
                        >
                          Mark Completed
                        </button>
                      )}
                      {l.status !== 'EXPIRED' && (
                        <button
                          onClick={() => moderateListing(l.listingId, 'EXPIRED')}
                          className="text-red-600 text-sm hover:underline"
                        >
                          Expire
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AdminDashboard;
