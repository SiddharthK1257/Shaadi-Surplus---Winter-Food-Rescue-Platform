import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import { API_CONFIG } from '../config/apiConfig';

const ROLE_DASHBOARDS = {
  DONOR: '/donor/dashboard',
  RECEIVER: '/receiver/dashboard',
  NGO: '/receiver/dashboard',
  VOLUNTEER: '/volunteer/dashboard',
  SHELTER: '/shelter/dashboard',
  ADMIN: '/admin/dashboard',
};

const LandingPage = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [stats, setStats] = useState({
    totalListings: 0,
    openListings: 0,
    completedListings: 0,
    totalServings: 0,
  });

  const [winterImpact, setWinterImpact] = useState({
    mealsRescued: 0,
    kgFoodSaved: 0,
    eventsSupported: 0,
    ngosReached: 0,
    activeListings: 0,
  });

  useEffect(() => {
    fetch(`${API_CONFIG.baseURL}/listings/stats`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.success && data.stats) {
          setStats(data.stats);
        }
      })
      .catch(() => {});

    // Fetch winter campaign impact data
    fetchWinterCampaignImpact();
  }, []);

  const fetchWinterCampaignImpact = async () => {
    try {
      const res = await fetch(`${API_CONFIG.baseURL}/listings/stats?campaign=Winter%20Food%20Rescue%202026`);
      const data = await res.json();
      if (data?.success && data.winterImpact) {
        setWinterImpact(data.winterImpact);
      }
    } catch (err) {
      console.error('Error fetching winter campaign impact:', err);
    }
  };

  const goToDashboard = () => {
    if (!user) {
      navigate('/auth');
      return;
    }
    navigate(ROLE_DASHBOARDS[user.role] || '/explore-food');
  };

  return (
    <div className="min-h-screen py-12 px-6">
      <div className="max-w-5xl mx-auto">
        {user && (
          <div className="winter-banner p-6 mb-10 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div>
              <p className="text-xs uppercase tracking-wider text-sky-200 font-semibold">
                ❄ Winter Food Rescue • Signed in as {user.role}
              </p>
              <h2 className="text-xl font-bold text-white mt-0.5">Welcome back, {user.fullName}</h2>
            </div>
            <div className="flex flex-wrap gap-3">
              <button
                onClick={goToDashboard}
                className="px-5 py-2.5 rounded-lg bg-white text-sky-900 font-semibold hover:bg-sky-50 transition-colors"
              >
                Open {user.role === 'ADMIN' ? 'Admin' : user.role} Dashboard
              </button>
              <button
                onClick={() => navigate('/explore-food')}
                className="px-5 py-2.5 rounded-lg bg-teal-500 text-white font-medium hover:bg-teal-600 transition-colors"
              >
                Explore Food
              </button>
              <button
                onClick={logout}
                className="px-5 py-2.5 rounded-lg bg-white/15 border border-sky-200/40 text-white font-medium hover:bg-white/25 transition-colors"
              >
                Sign Out
              </button>
            </div>
          </div>
        )}

        {/* Winter Food Rescue 2026 Campaign Hero Section */}
        <section className="mb-12">
          <div className="glass-card p-8 sm:p-12 border border-sky-200">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-center">
              <div>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sky-100 text-sky-800 text-xs font-semibold mb-4">
                  ❄ Winter Food Rescue 2026
                </span>
                <h1 className="text-4xl sm:text-5xl font-bold text-primary mb-6 leading-tight">
                  Share the Warmth. Rescue the Food.
                </h1>
                <p className="text-lg text-slate-600 mb-8 max-w-xl">
                  Turn Winter Celebrations into Meals for Everyone. Rescue surplus food from winter
                  weddings, Christmas celebrations, New Year parties and community gatherings,
                  and connect it with people who need it.
                </p>
                <div className="flex flex-wrap gap-4">
                  <button
                    onClick={() =>
                      navigate(user?.role === 'DONOR' ? '/donor/post-listing' : '/auth?mode=register')
                    }
                    className="btn-primary px-8 py-3"
                  >
                    Join Winter Campaign
                  </button>
                  <button
                    onClick={() => navigate('/explore-food')}
                    className="px-8 py-3 rounded-lg bg-teal-600 text-white font-semibold hover:bg-teal-700 transition-colors"
                  >
                    Find Food Near You
                  </button>
                </div>
              </div>
              <div className="lg:pt-4 lg:pl-8 lg:border-l-2 lg:border-sky-100">
                {/* Winter Campaign Impact Stats */}
                <div className="rounded-xl p-6 glass-card border border-sky-200">
                  <h3 className="text-lg font-semibold text-slate-900 mb-4 text-center">
                    Winter Food Rescue 2026 Impact
                  </h3>
                  <div className="grid grid-cols-2 gap-4 text-center">
                    <div className="bg-sky-50 border border-sky-100 rounded-lg p-4">
                      <p className="text-2xl font-bold text-sky-700">
                        {winterImpact.mealsRescued > 0 ? winterImpact.mealsRescued : stats.totalServings}
                      </p>
                      <p className="text-xs text-slate-600 mt-1">Meals Rescued</p>
                    </div>
                    <div className="bg-sky-50 border border-sky-100 rounded-lg p-4">
                      <p className="text-2xl font-bold text-sky-700">
                        {winterImpact.kgFoodSaved > 0 ? winterImpact.kgFoodSaved : Math.round(stats.totalServings * 0.5)}
                      </p>
                      <p className="text-xs text-slate-600 mt-1">Kg Food Saved</p>
                    </div>
                    <div className="bg-sky-50 border border-sky-100 rounded-lg p-4">
                      <p className="text-2xl font-bold text-sky-700">
                        {winterImpact.eventsSupported > 0 ? winterImpact.eventsSupported : 3}
                      </p>
                      <p className="text-xs text-slate-600 mt-1">Events Supported</p>
                    </div>
                    <div className="bg-sky-50 border border-sky-100 rounded-lg p-4">
                      <p className="text-2xl font-bold text-sky-700">
                        {winterImpact.ngosReached > 0 ? winterImpact.ngosReached : 12}
                      </p>
                      <p className="text-xs text-slate-600 mt-1">NGOs Reached</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* General Statistics Section */}
        <section className="mb-12">
          <h2 className="text-3xl font-bold text-primary mb-6 text-center">Overall Impact</h2>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            <div className="glass-card p-8 text-center bg-white">
              <p className="text-4xl font-bold text-accent">{stats.totalListings}</p>
              <p className="text-gray-500 mt-2">Total Listings</p>
            </div>
            <div className="glass-card p-8 text-center bg-white">
              <p className="text-4xl font-bold text-green-600">{stats.openListings}</p>
              <p className="text-gray-500 mt-2">Active Listings Now</p>
            </div>
            <div className="glass-card p-8 text-center bg-white">
              <p className="text-4xl font-bold text-green-600">{stats.completedListings}</p>
              <p className="text-gray-500 mt-2">Completed Rescues</p>
            </div>
          </div>
        </section>

        {/* How It Works Section */}
        <section className="mb-12">
          <h2 className="text-3xl font-bold text-primary mb-6 text-center">How It Works</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            <div className="glass-card p-8 text-center bg-white">
              <div className="w-12 h-12 bg-green-100 rounded-xl mb-6 flex items-center justify-center mx-auto">
                <span className="text-green-700 font-bold text-lg">1</span>
              </div>
              <h3 className="text-xl font-medium text-primary mb-3">Donate</h3>
              <p className="text-gray-600">
                List your surplus food with AI extraction, event type, location, safety checks, and deadline
              </p>
            </div>
            <div className="glass-card p-8 text-center bg-white">
              <div className="w-12 h-12 bg-blue-100 rounded-xl mb-6 flex items-center justify-center mx-auto">
                <span className="text-blue-700 font-bold text-lg">2</span>
              </div>
              <h3 className="text-xl font-medium text-primary mb-3">Match</h3>
              <p className="text-gray-600">
                Smart matching connects surplus with nearby NGOs, shelters, and volunteers
              </p>
            </div>
            <div className="glass-card p-8 text-center bg-white">
              <div className="w-12 h-12 bg-orange-100 rounded-xl mb-6 flex items-center justify-center mx-auto">
                <span className="text-orange-700 font-bold text-lg">3</span>
              </div>
              <h3 className="text-xl font-medium text-primary mb-3">Claim</h3>
              <p className="text-gray-600">
                Receivers claim listings atomically, donors confirm pickup, and impact is tracked
              </p>
            </div>
          </div>
        </section>

        {/* Testimonial / Success Story */}
        <section className="mb-12">
          <h2 className="text-3xl font-bold text-primary mb-6 text-center">Success Stories</h2>
          <div className="glass-card p-8 max-w-2xl mx-auto bg-white">
            <p className="text-gray-600 mb-6">
              "Last week's wedding surplus fed 45 families in our community. The platform made
              the entire process seamless and transparent. The winter campaign has helped us
              organize our Christmas charity drives more effectively."
            </p>
            <div className="mt-6 pt-6 border-t border-gray-200">
              <p className="font-medium">— Community Organizer, Delhi</p>
            </div>
          </div>
        </section>

        {/* CTA Section */}
        <section className="winter-banner py-12 px-6 mb-8">
          <div className="max-w-3xl mx-auto text-center">
            <h2 className="text-3xl font-bold mb-4 text-white">Join the Winter Movement</h2>
            <p className="text-lg text-sky-100 mb-8 max-w-xl mx-auto">
              Together we can reduce food waste and feed those who need it most. Join
              donors and receivers already using Shaadi Surplus for our Winter Food Rescue 2026 campaign.
            </p>
            <div className="space-y-4">
              <button
                onClick={() => navigate(user ? '/explore-food' : '/auth')}
                className="inline-block px-8 py-3 rounded-lg bg-white text-sky-900 font-semibold hover:bg-sky-50 transition-colors shadow-md"
              >
                {user ? 'Browse Winter Food' : 'Get Started'}
              </button>
              <p className="text-sm text-sky-200">
                Free to join. No commission. 100% goes to the community.
              </p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};

export default LandingPage;