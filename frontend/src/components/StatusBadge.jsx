import React from 'react';

const StatusBadge = ({
  status,
  size = 'md',
  className = '',
  ...props
}) => {
  const sizeStyles = {
    sm: { padding: '3px 6px', fontSize: '0.65rem' },
    md: { padding: '4px 8px', fontSize: '0.75rem' },
    lg: { padding: '6px 12px', fontSize: '0.875rem' }
  };

  const statusColors = {
    AVAILABLE: 'green',
    CLAIMED: 'blue',
    COMPLETED: 'green',
    EXPIRED: 'red',
    CANCELLED: 'gray',
    PENDING: 'yellow',
    CONFIRMED: 'blue',
    OPEN: 'green',
    DEFAULT: 'gray'
  };

  const color = statusColors[status] || 'gray';
  const style = sizeStyles[size] || sizeStyles.md;

  const palette = {
    green: { bg: '#d1f9c4', text: '#059669', border: '#10b981' },
    red: { bg: '#fecaca', text: '#dc2626', border: '#dc2626' },
    blue: { bg: '#bfdbfe', text: '#1e40af', border: '#3b82f6' },
    yellow: { bg: '#fef3c7', text: '#d97706', border: '#eab308' },
    gray: { bg: '#e5e7eb', text: '#374151', border: '#6b7280' }
  }[color];

  return (
    <span
      className={className}
      style={{
        ...style,
        backgroundColor: palette.bg,
        color: palette.text,
        border: `1px solid ${palette.border}`,
        borderRadius: '100px',
        fontWeight: '500',
        display: 'inline-flex',
        alignItems: 'center',
        whiteSpace: 'nowrap',
        ...props.style
      }}
      {...props}
    >
      {status}
    </span>
  );
};

export default StatusBadge;
export { StatusBadge };
