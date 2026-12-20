import { useState, useEffect } from 'react';
import { useNavigate, useSearchParams, useLocation, Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import { API_CONFIG } from '../config/apiConfig';

const ROLE_DASHBOARDS = {
  DONOR: '/donor/dashboard',
  RECEIVER: '/receiver/dashboard',
  NGO: '/receiver/dashboard',
  VOLUNTEER: '/volunteer/dashboard',
  SHELTER: '/shelter/dashboard',
  ADMIN: '/admin/dashboard',
};

const AuthPage = () => {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  const initialMode =
    location.pathname === '/register' || searchParams.get('mode') === 'register'
      ? 'register'
      : 'login';

  const [mode, setMode] = useState(initialMode);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const [formData, setFormData] = useState({
    fullName: '',
    email: '',
    phone: '',
    role: 'DONOR',
    organizationName: '',
    password: '',
  });

  useEffect(() => {
    setMode(
      location.pathname === '/register' || searchParams.get('mode') === 'register'
        ? 'register'
        : 'login'
    );
  }, [location.pathname, searchParams]);

  useEffect(() => {
    if (user) {
      const target = searchParams.get('redirect') || ROLE_DASHBOARDS[user.role] || '/';
      navigate(target, { replace: true });
    }
  }, [user, navigate, searchParams]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const endpoint = mode === 'login' ? '/auth/login' : '/auth/register';
      const payload =
        mode === 'login'
          ? { email: formData.email, password: formData.password }
          : {
              fullName: formData.fullName,
              email: formData.email,
              phone: formData.phone,
              role: formData.role,
              organizationName: formData.organizationName,
              password: formData.password,
            };

      const res = await fetch(`${API_CONFIG.baseURL}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        setError(data.error || 'Authentication failed');
        return;
      }

      login(data.token, data.user);
      toast.success(
        mode === 'login'
          ? `Welcome back, ${data.user.fullName}!`
          : `Account created! Welcome, ${data.user.fullName}!`
      );
      const target = searchParams.get('redirect') || ROLE_DASHBOARDS[data.user.role] || '/';
      navigate(target, { replace: true });
    } catch (err) {
      console.error('Auth error:', err);
      setError('Unable to reach server. Make sure the backend is running on port 3001.');
    } finally {
      setSubmitting(false);
    }
  };

  const quickLogin = async (email, password) => {
    setError('');
    setSubmitting(true);
    try {
      const res = await fetch(`${API_CONFIG.baseURL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setError(data.error || 'Demo login failed');
        return;
      }
      login(data.token, data.user);
      toast.success(`Signed in as ${data.user.fullName} (${data.user.role})`);
      navigate(ROLE_DASHBOARDS[data.user.role] || '/', { replace: true });
    } catch (err) {
      setError('Unable to reach server. Make sure the backend is running.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] py-12 px-4 flex items-center justify-center">
      <div className="w-full max-w-md">
        <div className="glass-card p-8 shadow-lg">
          <div className="text-center mb-6">
            <img
              src="/logo.png"
              onError={(e) => {
                e.currentTarget.src = '/logo.svg';
              }}
              alt="Shaadi Surplus Logo"
              className="w-14 h-14 mx-auto mb-3 rounded-2xl shadow-sm object-cover"
            />
            <h1 className="text-2xl font-bold text-slate-900">
              {mode === 'login' ? 'Sign In to Shaadi Surplus' : 'Create Your Account'}
            </h1>
            <p className="text-sm text-gray-600 mt-1">
              {mode === 'login'
                ? 'Access your donor, receiver, volunteer, or shelter dashboard'
                : 'Join our AI-powered food rescue network'}
            </p>
          </div>

          <div className="flex rounded-lg bg-gray-100 p-1 mb-6">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
              }}
              className={`flex-1 py-2 text-sm font-medium rounded-md transition-colors ${
                mode === 'login' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError('');
              }}
              className={`flex-1 py-2 text-sm font-medium rounded-md transition-colors ${
                mode === 'register' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600'
              }`}
            >
              Register
            </button>
          </div>

          {error && <div className="alert alert-error text-sm">{error}</div>}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    name="fullName"
                    value={formData.fullName}
                    onChange={handleChange}
                    required
                    placeholder="e.g. Aarav Sharma"
                    className="input-field"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Role
                  </label>
                  <select
                    name="role"
                    value={formData.role}
                    onChange={handleChange}
                    className="input-field"
                  >
                    <option value="DONOR">Donor (Event Host / Caterer)</option>
                    <option value="RECEIVER">Receiver (Community / Individual)</option>
                    <option value="VOLUNTEER">Volunteer (Pickup & Delivery)</option>
                    <option value="SHELTER">Shelter</option>
                    <option value="NGO">NGO</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Organization / Venue Name (optional)
                  </label>
                  <input
                    type="text"
                    name="organizationName"
                    value={formData.organizationName}
                    onChange={handleChange}
                    placeholder="e.g. Royal Palace Banquet or Hope Shelter"
                    className="input-field"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Phone Number (optional)
                  </label>
                  <input
                    type="tel"
                    name="phone"
                    value={formData.phone}
                    onChange={handleChange}
                    placeholder="+91 98765 43210"
                    className="input-field"
                  />
                </div>
              </>
            )}

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Email Address
              </label>
              <input
                type="email"
                name="email"
                value={formData.email}
                onChange={handleChange}
                required
                placeholder="you@example.com"
                className="input-field"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Password
              </label>
              <input
                type="password"
                name="password"
                value={formData.password}
                onChange={handleChange}
                required
                minLength={6}
                placeholder="Enter password"
                className="input-field"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full btn-primary disabled:opacity-50"
            >
              {submitting
                ? 'Please wait...'
                : mode === 'login'
                  ? 'Sign In'
                  : 'Create Account'}
            </button>
          </form>

          {/* Quick Demo Accounts */}
          <div className="mt-6 pt-6 border-t border-gray-200">
            <p className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-3 text-center">
              Quick Demo Sign-In
            </p>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <button
                type="button"
                disabled={submitting}
                onClick={() => quickLogin('donor@shaadishare.demo', 'DemoPass@123')}
                className="px-3 py-2 rounded-lg border border-gray-200 hover:border-accent hover:text-accent text-gray-700 transition-colors"
              >
                Demo Donor
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => quickLogin('receiver@shaadishare.demo', 'DemoPass@123')}
                className="px-3 py-2 rounded-lg border border-gray-200 hover:border-accent hover:text-accent text-gray-700 transition-colors"
              >
                Demo Receiver
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => quickLogin('volunteer@shaadishare.demo', 'DemoPass@123')}
                className="px-3 py-2 rounded-lg border border-gray-200 hover:border-accent hover:text-accent text-gray-700 transition-colors"
              >
                Demo Volunteer
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => quickLogin('shelter@shaadishare.demo', 'DemoPass@123')}
                className="px-3 py-2 rounded-lg border border-gray-200 hover:border-accent hover:text-accent text-gray-700 transition-colors"
              >
                Demo Shelter
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => quickLogin('admin@shaadishare.demo', 'AdminPass@123')}
                className="col-span-2 px-3 py-2 rounded-lg border border-gray-200 hover:border-accent hover:text-accent text-gray-700 transition-colors"
              >
                Demo Admin
              </button>
            </div>
          </div>

          <div className="mt-4 text-center">
            <Link to="/explore-food" className="text-xs text-gray-500 hover:text-gray-800">
              Browse available food without signing in →
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AuthPage;
