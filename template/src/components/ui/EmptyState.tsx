import React from 'react';
import { HelpCircle } from 'lucide-react';

interface EmptyStateProps {
  title: string;
  description: string;
  actionButton?: React.ReactNode;
  icon?: React.ReactNode;
}

export const EmptyState: React.FC<EmptyStateProps> = ({ 
  title, 
  description, 
  actionButton,
  icon = <HelpCircle size={48} className="text-light" />
}) => {
  return (
    <div 
      className="card flex-center" 
      style={{ 
        flexDirection: 'column', 
        padding: '60px 40px', 
        textAlign: 'center', 
        gap: '16px',
        maxWidth: '540px',
        margin: '40px auto'
      }}
    >
      <div style={{ padding: '16px', backgroundColor: 'var(--background)', borderRadius: 'var(--radius-full)' }}>
        {icon}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
        <h3 style={{ fontSize: '16px', fontWeight: 700, color: 'var(--text-primary)' }}>{title}</h3>
        <p style={{ fontSize: '13px', color: 'var(--text-secondary)', maxWidth: '320px' }}>{description}</p>
      </div>
      {actionButton && <div style={{ marginTop: '8px' }}>{actionButton}</div>}
    </div>
  );
};
export default EmptyState;
