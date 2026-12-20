import { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { Menu, X, LogOut, User, Bell, Snowflake } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export const Navbar = ({ onReplayIntro }) => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  const role = user?.role;
  const isDonor = role === 'DONOR';
  const isReceiver = role === 'RECEIVER' || role === 'NGO';
  const isVolunteer = role === 'VOLUNTEER';
  const isShelter = role === 'SHELTER';
  const isAdmin = role === 'ADMIN';

  const handleLogout = () => {
    logout();
    setMobileOpen(false);
    navigate('/');
  };

  const linkClass = (path) =>
    `text-sm font-medium px-3 py-2 rounded-lg transition-colors ${
      location.pathname === path
        ? 'text-sky-800 bg-sky-100/90 border border-sky-200/70'
        : 'text-slate-600 hover:text-sky-900 hover:bg-sky-50/80'
    }`;

  return (
    <nav className="fixed top-0 left-0 right-0 z-50 bg-white/85 backdrop-blur-md border-b border-sky-200/80 shadow-sm">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <Link
          to="/"
          className="text-xl font-bold text-slate-900 flex items-center gap-2.5 shrink-0"
        >
          <img
            src="/logo.png"
            onError={(e) => {
              e.currentTarget.src = '/logo.svg';
            }}
            alt="Shaadi Surplus Logo"
            className="w-9 h-9 rounded-xl shadow-sm object-cover"
          />
          <span className="tracking-tight">Shaadi Surplus</span>
        </Link>

        {/* Desktop Navigation */}
        <div className="hidden md:flex items-center gap-1">
          <Link to="/" className={linkClass('/')}>
            Home
          </Link>
          <Link to="/explore-food" className={linkClass('/explore-food')}>
            Explore Food
          </Link>

          {isDonor && (
            <>
              <Link to="/donor/dashboard" className={linkClass('/donor/dashboard')}>
                Donor Dashboard
              </Link>
              <Link to="/donor/post-listing" className={linkClass('/donor/post-listing')}>
                Post Listing
              </Link>
            </>
          )}

          {isReceiver && (
            <>
              <Link to="/receiver/dashboard" className={linkClass('/receiver/dashboard')}>
                Dashboard
              </Link>
              <Link to="/receiver/claims" className={linkClass('/receiver/claims')}>
                My Claims
              </Link>
            </>
          )}

          {isVolunteer && (
            <Link to="/volunteer/dashboard" className={linkClass('/volunteer/dashboard')}>
              Volunteer Dashboard
            </Link>
          )}

          {isShelter && (
            <Link to="/shelter/dashboard" className={linkClass('/shelter/dashboard')}>
              Shelter Dashboard
            </Link>
          )}

          {isAdmin && (
            <Link to="/admin/dashboard" className={linkClass('/admin/dashboard')}>
              Admin Panel
            </Link>
          )}
        </div>

        {/* Auth / User Controls */}
        <div className="hidden md:flex items-center gap-2.5">
          {onReplayIntro && (
            <button
              type="button"
              onClick={onReplayIntro}
              title="Replay Winter Intro"
              className="flex items-center gap-1 text-xs font-medium text-sky-700 hover:text-sky-900 px-2.5 py-1.5 rounded-lg bg-sky-50 hover:bg-sky-100 border border-sky-200 transition-colors"
            >
              <Snowflake className="w-3.5 h-3.5" />
              <span>Intro</span>
            </button>
          )}
          {user ? (
            <>
              <Link
                to="/notifications"
                className="p-2 text-slate-600 hover:text-sky-900 rounded-lg hover:bg-sky-50"
                title="Notifications"
              >
                <Bell className="w-4 h-4" />
              </Link>
              <Link
                to="/profile"
                className="flex items-center gap-1.5 text-sm text-slate-700 hover:text-sky-900 px-2.5 py-1.5 rounded-lg hover:bg-sky-50"
              >
                <User className="w-4 h-4" />
                <span className="max-w-[140px] truncate">{user.fullName}</span>
                <span className="text-xs px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 font-medium">
                  {user.role}
                </span>
              </Link>
              <button
                onClick={handleLogout}
                className="flex items-center gap-1.5 text-sm text-slate-600 hover:text-red-600 px-3 py-1.5 rounded-lg hover:bg-red-50 transition-colors"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign Out</span>
              </button>
            </>
          ) : (
            <>
              <Link
                to="/auth"
                className="text-sm font-medium text-slate-700 hover:text-sky-900 px-3 py-2"
              >
                Sign In
              </Link>
              <Link
                to="/auth?mode=register"
                className="text-sm font-semibold px-4 py-2 rounded-lg bg-accent text-white hover:bg-accent-hover transition-colors shadow-sm"
              >
                Get Started
              </Link>
            </>
          )}
        </div>

        {/* Mobile menu button */}
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          className="md:hidden p-2 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-sky-50"
          aria-label="Toggle menu"
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="md:hidden border-t border-sky-200 bg-white/95 backdrop-blur-md px-4 py-3 space-y-2">
          <Link to="/" onClick={() => setMobileOpen(false)} className="block px-3 py-2 rounded-lg text-sm text-slate-700 hover:bg-sky-50">
            Home
          </Link>
          <Link to="/explore-food" onClick={() => setMobileOpen(false)} className="block px-3 py-2 rounded-lg text-sm text-slate-700 hover:bg-sky-50">
            Explore Food
          </Link>
          {isDonor && (
            <>
              <Link to="/donor/dashboard" onClick={() => setMobileOpen(false)} className="block px-3 py-2 rounded-lg text-sm text-slate-700 hover:bg-sky-50">
                Donor Dashboard
              </Link>
              <Link to="/donor/post-listing" onClick={() => setMobileOpen(false)} className="block px-3 py-2 rounded-lg text-sm text-slate-700 hover:bg-sky-50">
                Post Listing
              </Link>
            </>
          )}
          {isReceiver && (
            <>
              <Link to="/receiver/dashboard" onClick={() => setMobileOpen(false)} className="block px-3 py-2 rounded-lg text-sm text-slate-700 hover:bg-sky-50">
                Dashboard
              </Link>
              <Link to="/receiver/claims" onClick={() => setMobileOpen(false)} className="block px-3 py-2 rounded-lg text-sm text-slate-700 hover:bg-sky-50">
                My Claims
              </Link>
            </>
          )}
          {isVolunteer && (
            <Link to="/volunteer/dashboard" onClick={() => setMobileOpen(false)} className="block px-3 py-2 rounded-lg text-sm text-slate-700 hover:bg-sky-50">
              Volunteer Dashboard
            </Link>
          )}
          {isShelter && (
            <Link to="/shelter/dashboard" onClick={() => setMobileOpen(false)} className="block px-3 py-2 rounded-lg text-sm text-slate-700 hover:bg-sky-50">
              Shelter Dashboard
            </Link>
          )}
          {isAdmin && (
            <Link to="/admin/dashboard" onClick={() => setMobileOpen(false)} className="block px-3 py-2 rounded-lg text-sm text-slate-700 hover:bg-sky-50">
              Admin Panel
            </Link>
          )}
          {onReplayIntro && (
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onReplayIntro();
              }}
              className="w-full text-left px-3 py-2 rounded-lg text-sm text-sky-700 hover:bg-sky-50"
            >
              ❄ Replay Winter Intro
            </button>
          )}
          {user ? (
            <>
              <Link to="/notifications" onClick={() => setMobileOpen(false)} className="block px-3 py-2 rounded-lg text-sm text-slate-700 hover:bg-sky-50">
                Notifications
              </Link>
              <Link to="/profile" onClick={() => setMobileOpen(false)} className="block px-3 py-2 rounded-lg text-sm text-slate-700 hover:bg-sky-50">
                Profile ({user.fullName})
              </Link>
              <button
                onClick={handleLogout}
                className="w-full text-left px-3 py-2 rounded-lg text-sm text-red-600 hover:bg-red-50"
              >
                Sign Out
              </button>
            </>
          ) : (
            <Link
              to="/auth"
              onClick={() => setMobileOpen(false)}
              className="block text-center px-4 py-2 rounded-lg bg-accent text-white text-sm font-semibold"
            >
              Sign In / Register
            </Link>
          )}
        </div>
      )}
    </nav>
  );
};

export default Navbar;
