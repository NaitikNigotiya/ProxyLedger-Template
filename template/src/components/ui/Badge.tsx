import React from 'react';

interface BadgeProps {
  variant?: 'primary' | 'success' | 'warning' | 'danger' | 'info' | 'neutral';
  children: React.ReactNode;
  title?: string;
  className?: string;
  style?: React.CSSProperties;
}

export const Badge: React.FC<BadgeProps> = ({ 
  variant = 'neutral', 
  children, 
  title,
  className = '',
  style
}) => {
  return (
    <span className={`badge badge-${variant} ${className}`} title={title} style={style}>
      {children}
    </span>
  );
};
export default Badge;
