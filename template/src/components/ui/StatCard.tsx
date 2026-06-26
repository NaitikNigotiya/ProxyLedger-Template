import React from 'react';

interface StatCardProps {
  label: string;
  value: string | number;
  subtext?: string | React.ReactNode;
  icon?: React.ReactNode;
  iconBgLetter?: string;
  valueClass?: string;
}

export const StatCard: React.FC<StatCardProps> = ({ 
  label, 
  value, 
  subtext, 
  icon, 
  iconBgLetter, 
  valueClass = '' 
}) => {
  return (
    <div className="stat-card">
      <span className="stat-label">
        {icon}
        <span>{label}</span>
      </span>
      <span className={`stat-value ${valueClass}`}>{value}</span>
      
      {subtext && (
        <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-light)', marginTop: '6px', display: 'block' }}>
          {subtext}
        </span>
      )}
      
      {iconBgLetter && <span className="stat-icon-bg">{iconBgLetter}</span>}
    </div>
  );
};
export default StatCard;
