import { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import { API_CONFIG } from '../config/apiConfig';

export const Profile = () => {
  const { user, updateUser } = useAuth();
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formData, setFormData] = useState({
    fullName: '',
    email: '',
    phone: '',
    organizationName: '',
  });

  useEffect(() => {
    if (user) {
      setFormData({
        fullName: user.fullName || '',
        email: user.email || '',
        phone: user.phone || '',
        organizationName: user.organizationName || '',
      });
    }
  }, [user]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch(`${API_CONFIG.baseURL}/auth/me`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localStorage.getItem('authToken')}`,
        },
        body: JSON.stringify(formData),
      });
      const data = await res.json();
      if (data.success && data.user) {
        updateUser(data.user);
        toast.success('Profile updated!');
        setEditing(false);
      } else {
        toast.error(data.error || 'Failed to update profile');
      }
    } catch (err) {
      console.error('Profile update error:', err);
      toast.error('Network error updating profile');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="py-12 px-6">
      <div className="max-w-md mx-auto">
        <h2 className="text-2xl font-bold text-gray-900 text-center mb-8">Profile</h2>

        {editing ? (
          <form onSubmit={handleSubmit} className="glass-card p-6 bg-white space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Full Name</label>
              <input
                type="text"
                name="fullName"
                value={formData.fullName}
                onChange={handleChange}
                className="input-field"
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
              <input
                type="email"
                name="email"
                value={formData.email}
                className="input-field bg-gray-50"
                disabled
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Phone</label>
              <input
                type="tel"
                name="phone"
                value={formData.phone}
                onChange={handleChange}
                className="input-field"
                placeholder="+91 XXXXXXXXXX"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Organization Name</label>
              <input
                type="text"
                name="organizationName"
                value={formData.organizationName}
                onChange={handleChange}
                className="input-field"
                placeholder="e.g. Local NGO or Shelter"
              />
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="px-4 py-2 rounded-lg border border-gray-300 text-gray-600 hover:text-gray-900"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-lg bg-blue-600 text-white font-medium hover:bg-blue-700 disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        ) : (
          <div className="glass-card p-8 rounded-xl text-center bg-white">
            <div className="w-20 h-20 rounded-full mx-auto mb-4 bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center text-white text-2xl font-bold">
              {user?.fullName?.charAt(0)?.toUpperCase() || 'U'}
            </div>
            <h3 className="text-xl font-bold text-gray-900 mb-1">
              {user?.fullName || 'Loading...'}
            </h3>
            <p className="text-gray-500 mb-2">{user?.email || ''}</p>
            {user?.role && (
              <p className="inline-block px-3 py-1 rounded-full bg-gray-100 text-xs font-semibold text-gray-700 mb-3">
                {user.role}
              </p>
            )}
            {user?.phone && <p className="text-sm text-gray-500 mb-1">Phone: {user.phone}</p>}
            {user?.organizationName && (
              <p className="text-sm text-gray-500 mb-4">
                Organization: {user.organizationName}
              </p>
            )}
            <div className="mt-4">
              <button
                onClick={() => setEditing(true)}
                className="w-full px-6 py-3 rounded-lg bg-gray-100 text-gray-800 font-medium hover:bg-gray-200 transition-colors"
              >
                Edit Profile
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default Profile;
