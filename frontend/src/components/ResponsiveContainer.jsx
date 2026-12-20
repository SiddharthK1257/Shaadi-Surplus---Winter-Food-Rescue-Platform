import React, { useState, useEffect } from 'react';

const useMediaQuery = (query) => {
  const [matches, setMatches] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia(query).matches : false
  );

  useEffect(() => {
    const media = window.matchMedia(query);
    const listener = (e) => setMatches(e.matches);
    setMatches(media.matches);
    media.addEventListener('change', listener);
    return () => media.removeEventListener('change', listener);
  }, [query]);

  return matches;
};

const ResponsiveContainer = ({
  children,
  desktopClass = '',
  mobileClass = '',
  tabletClass = '',
  className = '',
  ...props
}) => {
  const matchesDesktop = useMediaQuery('(min-width: 1024px)');
  const matchesTablet = useMediaQuery('(min-width: 640px) and (max-width: 1023px)');

  const activeClass = matchesDesktop
    ? desktopClass
    : matchesTablet
      ? tabletClass
      : mobileClass;

  return (
    <div className={`${activeClass} ${className}`.trim()} {...props}>
      {children}
    </div>
  );
};

export default ResponsiveContainer;
export { ResponsiveContainer };
