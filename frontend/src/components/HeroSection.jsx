import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export const HeroSection = () => {
  const { user } = useAuth();

  const dashboardPath =
    user?.role === 'DONOR'
      ? '/donor/dashboard'
      : user?.role === 'ADMIN'
        ? '/admin/dashboard'
        : user?.role === 'VOLUNTEER'
          ? '/volunteer/dashboard'
          : user?.role === 'SHELTER'
            ? '/shelter/dashboard'
            : '/receiver/dashboard';

  return (
    <section className="py-24 md:py-32 px-6 md:px-8 bg-gradient-to-b from-gray-900 via-gray-800 to-gray-900 min-h-[70vh] flex items-center justify-center text-center">
      <div className="max-w-2xl mx-auto">
        <h1 className="text-4xl md:text-6xl font-bold text-white mb-6 tracking-tight">
          Transform Food Waste into{' '}
          <span className="inline-block bg-white/20 rounded-full px-4 py-1">
            Life-Saving
          </span>
        </h1>
        <p className="text-lg text-white/75 max-w-2xl mx-auto mb-8">
          An AI-powered platform connecting donors with excess food to nearby receivers who can claim it before it expires. Join the food rescue movement.
        </p>
        <div className="flex flex-col sm:flex-row gap-4 justify-center">
          {user ? (
            <Link
              to={dashboardPath}
              className="inline-block px-8 py-3 rounded-full border border-white bg-white text-gray-950 font-semibold hover:bg-gray-100 transition-colors"
            >
              My Dashboard
            </Link>
          ) : (
            <Link
              to="/explore-food"
              className="inline-block px-8 py-3 rounded-full border border-white bg-white text-gray-950 font-semibold hover:bg-gray-100 transition-colors"
            >
              Explore Food
            </Link>
          )}
          {!user && (
            <Link
              to="/auth"
              className="inline-block px-8 py-3 rounded-full border border-white/50 text-white font-semibold hover:border-white transition-colors"
            >
              Sign In / Donate
            </Link>
          )}
        </div>
      </div>
    </section>
  );
};

export default HeroSection;
