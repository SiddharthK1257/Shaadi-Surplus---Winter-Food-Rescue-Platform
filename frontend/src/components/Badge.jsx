import React from 'react';

const Badge = ({
  status,
  className = '',
  children,
  ...props
}) => {
  const statusStyles = {
    AVAILABLE: { backgroundColor: '#dcfce7', color: '#166534' },
    CLAIMED: { backgroundColor: '#dbeafe', color: '#1e40af' },
    COMPLETED: { backgroundColor: '#dcfce7', color: '#166534' },
    EXPIRED: { backgroundColor: '#fee2e2', color: '#991b1b' },
    CANCELLED: { backgroundColor: '#f3f4f6', color: '#374151' },
    PENDING: { backgroundColor: '#fef9c3', color: '#854d0e' },
    OPEN: { backgroundColor: '#dbeafe', color: '#1e40af' },
    DEFAULT: { backgroundColor: '#f3f4f6', color: '#374151' }
  };

  const colorInfo = statusStyles[status] || statusStyles.DEFAULT;

  return (
    <span
      className={className}
      style={{
        backgroundColor: colorInfo.backgroundColor,
        color: colorInfo.color,
        padding: '4px 8px',
        borderRadius: '4px',
        fontSize: '0.75rem',
        fontWeight: '500',
        display: 'inline-flex',
        alignItems: 'center',
        ...props.style
      }}
      {...props}
    >
      {children || status}
    </span>
  );
};

export default Badge;
export { Badge };
