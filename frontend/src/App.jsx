import { useState } from 'react';
import { createBrowserRouter, RouterProvider, Outlet, Link, Navigate, useLocation } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthContextProvider, useAuth } from './context/AuthContext';
import { UserContextProvider } from './context/UserContext';
import { DemoModeProvider } from './context/DemoModeContext';
import Navbar from './components/Navbar.jsx';
import IntroVideoOverlay from './components/IntroVideoOverlay.jsx';
import SnowfallOverlay from './components/SnowfallOverlay.jsx';
import DonorDashboard from './pages/Donor/DonorDashboard.jsx';
import CreateListing from './pages/Donor/CreateListing.jsx';
import PostListing from './pages/PostListing.jsx';
import ExploreFood from './pages/ExploreFood.jsx';
import FoodDetails from './pages/FoodDetails.jsx';
import ReceiverDashboard from './pages/Receiver/ReceiverDashboard.jsx';
import ReceiverClaims from './pages/Receiver/ReceiverClaims.jsx';
import VolunteerDashboard from './pages/VolunteerDashboard.jsx';
import ShelterDashboard from './pages/ShelterDashboard.jsx';
import Notifications from './pages/Notifications.jsx';
import AdminDashboard from './pages/Admin/AdminDashboard.jsx';
import ListingDetails from './pages/ListingDetails.jsx';
import LandingPage from './pages/LandingPage.jsx';
import Profile from './pages/Profile.jsx';
import AuthPage from './pages/AuthPage.jsx';
import './index.css';

function AppLayout({ onReplayIntro }) {
  return (
    <div className="min-h-screen bg-transparent text-primary relative">
      <SnowfallOverlay />
      <Navbar onReplayIntro={onReplayIntro} />
      <main className="pt-16 relative z-20">
        <Outlet />
      </main>
    </div>
  );
}

// AuthGuard: Protects routes based on authentication and optional role(s)
function AuthGuard({ role, children }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="py-12 px-6 max-w-3xl mx-auto">
        <div className="alert alert-loading text-center">Checking session...</div>
      </div>
    );
  }

  if (!user) {
    const redirect = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/auth?redirect=${redirect}`} replace />;
  }

  if (role) {
    const allowedRoles = Array.isArray(role) ? role : [role];
    if (!allowedRoles.includes(user.role) && user.role !== 'ADMIN') {
      return (
        <div className="py-16 px-6 max-w-xl mx-auto text-center">
          <div className="glass-card p-8">
            <h2 className="text-2xl font-bold text-red-600 mb-2">Access Denied</h2>
            <p className="text-slate-600 mb-6">
              This page requires {allowedRoles.join(' or ')} access. You are currently signed in as{' '}
              <span className="font-semibold">{user.role}</span>.
            </p>
            <Link to="/" className="btn-primary inline-block">
              Back to Home
            </Link>
          </div>
        </div>
      );
    }
  }

  return children;
}

function NotFoundPage() {
  return (
    <div className="py-20 px-6 text-center max-w-xl mx-auto">
      <div className="glass-card p-8">
        <h1 className="text-3xl font-bold text-slate-900 mb-3">Page Not Found</h1>
        <p className="text-slate-600 mb-6">
          The page you are looking for does not exist or has been moved.
        </p>
        <Link to="/" className="btn-primary inline-block">
          Go Home
        </Link>
      </div>
    </div>
  );
}

const createAppRouter = (onReplayIntro) =>
  createBrowserRouter([
    {
      element: <AppLayout onReplayIntro={onReplayIntro} />,
      children: [
        { path: '/', element: <LandingPage /> },
        { path: '/auth', element: <AuthPage /> },
        { path: '/login', element: <AuthPage /> },
        { path: '/register', element: <AuthPage /> },
        { path: '/explore-food', element: <ExploreFood /> },
        { path: '/explore', element: <ExploreFood /> },
        { path: '/food/:id', element: <FoodDetails /> },
        { path: '/listing/:id', element: <ListingDetails /> },
        {
          path: '/donor/dashboard',
          element: (
            <AuthGuard role="DONOR">
              <DonorDashboard />
            </AuthGuard>
          ),
        },
        {
          path: '/donor/create-listing',
          element: (
            <AuthGuard role="DONOR">
              <CreateListing />
            </AuthGuard>
          ),
        },
        {
          path: '/donor/post-listing',
          element: (
            <AuthGuard role="DONOR">
              <PostListing />
            </AuthGuard>
          ),
        },
        {
          path: '/receiver/dashboard',
          element: (
            <AuthGuard role={['RECEIVER', 'NGO']}>
              <ReceiverDashboard />
            </AuthGuard>
          ),
        },
        {
          path: '/receiver/claims',
          element: (
            <AuthGuard role={['RECEIVER', 'NGO', 'VOLUNTEER', 'SHELTER']}>
              <ReceiverClaims />
            </AuthGuard>
          ),
        },
        {
          path: '/volunteer/dashboard',
          element: (
            <AuthGuard role="VOLUNTEER">
              <VolunteerDashboard />
            </AuthGuard>
          ),
        },
        {
          path: '/shelter/dashboard',
          element: (
            <AuthGuard role="SHELTER">
              <ShelterDashboard />
            </AuthGuard>
          ),
        },
        {
          path: '/notifications',
          element: (
            <AuthGuard>
              <Notifications />
            </AuthGuard>
          ),
        },
        {
          path: '/admin/dashboard',
          element: (
            <AuthGuard role="ADMIN">
              <AdminDashboard />
            </AuthGuard>
          ),
        },
        {
          path: '/profile',
          element: (
            <AuthGuard>
              <Profile />
            </AuthGuard>
          ),
        },
        { path: '*', element: <NotFoundPage /> },
      ],
    },
  ]);

export default function App() {
  const [showIntro, setShowIntro] = useState(true);
  const [router] = useState(() => createAppRouter(() => setShowIntro(true)));

  return (
    <AuthContextProvider>
      <UserContextProvider>
        <DemoModeProvider>
          <IntroVideoOverlay open={showIntro} onComplete={() => setShowIntro(false)} />
          <Toaster position="top-right" />
          <RouterProvider router={router} />
        </DemoModeProvider>
      </UserContextProvider>
    </AuthContextProvider>
  );
}
