import React from 'react';
import { Link } from 'react-router-dom';

const NavLink = ({
  to,
  children,
  className = '',
  isActive = false,
  ...props
}) => {
  const activeClass = isActive
    ? 'text-primary bg-primary/10 border-primary'
    : 'text-gray-600 hover:text-primary transition-colors';

  return (
    <Link
      to={to}
      className={`${activeClass} ${className}`.trim()}
      style={{
        ...(isActive && {
          color: 'var(--primary)',
          backgroundColor: 'rgba(24, 24, 27, 0.1)',
          border: '1px solid var(--border)'
        })
      }}
      {...props}
    >
      {children}
    </Link>
  );
};

export default NavLink;
export { NavLink };
