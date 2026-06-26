import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Edit2, Trash2, ArrowRight } from 'lucide-react';
import { Friend } from '../../types';
import { Avatar } from './Avatar';
import { Badge } from './Badge';
import { getReliabilityDetails } from '../../lib/utils';

interface FriendCardProps {
  friend: Friend;
  onEdit: (friend: Friend) => void;
  onDelete: (friend: Friend) => void;
}

export const FriendCard: React.FC<FriendCardProps> = ({ friend, onEdit, onDelete }) => {
  const navigate = useNavigate();

  // Stats fallbacks
  const given = friend.totalGiven || 0;
  const received = friend.totalReceived || 0;
  const balance = friend.balance || 0;
  const reliability = friend.reliability !== undefined ? friend.reliability : 50;

  const { label, status } = getReliabilityDetails(reliability);

  const isPositive = balance > 0;
  const isNegative = balance < 0;

  return (
    <div className="card friend-directory-card" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {/* Header Profile Row */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <Avatar name={friend.name} color={friend.colorAvatar} size="md" />
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <h4 style={{ fontSize: '15px', fontWeight: 700, color: 'var(--text-primary)' }}>{friend.name}</h4>
            <span style={{ fontSize: '11px', color: 'var(--text-light)', marginTop: '2px' }}>
              Active: {friend.lastActivity}
            </span>
          </div>
        </div>
        <Badge variant={status}>{label}</Badge>
      </div>

      {/* Stats Mini Grid */}
      <div 
        style={{ 
          display: 'grid', 
          gridTemplateColumns: 'repeat(3, 1fr)', 
          textAlign: 'center', 
          padding: '12px', 
          backgroundColor: 'var(--background)',
          borderRadius: 'var(--radius-md)',
          border: '1px solid var(--border)'
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
          <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-light)', uppercase: 'true' } as any}>Given</span>
          <span style={{ fontSize: '14px', fontWeight: 700, color: 'var(--text-primary)' }}>{given}</span>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', borderLeft: '1px solid var(--border)', borderRight: '1px solid var(--border)' }}>
          <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-light)', uppercase: 'true' } as any}>Received</span>
          <span style={{ fontSize: '14px', fontWeight: 700, color: 'var(--text-primary)' }}>{received}</span>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
          <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-light)', uppercase: 'true' } as any}>Balance</span>
          <span className={isPositive ? 'text-success' : isNegative ? 'text-danger' : ''} style={{ fontSize: '14px', fontWeight: 700 }}>
            {isPositive ? `+${balance}` : balance}
          </span>
        </div>
      </div>

      {/* Reliability Progress Bar */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', fontWeight: 600, color: 'var(--text-secondary)' }}>
          <span>Reliability Index</span>
          <span className={`text-${status}`}>{reliability}%</span>
        </div>
        <div style={{ width: '100%', height: '6px', backgroundColor: 'var(--border)', borderRadius: 'var(--radius-full)', overflow: 'hidden' }}>
          <div 
            style={{ 
              width: `${reliability}%`, 
              height: '100%', 
              backgroundColor: `var(--${status})`, 
              borderRadius: 'var(--radius-full)',
              transition: 'width 0.6s ease'
            }}
          ></div>
        </div>
      </div>

      {/* Footer Actions */}
      <div style={{ display: 'flex', justifySelf: 'flex-end', marginTop: 'auto', gap: '12px', alignItems: 'center', paddingTop: '8px' }}>
        <button 
          className="btn btn-outline btn-sm"
          onClick={() => navigate(`/friends/${friend.id}`)}
          style={{ flex: 1 }}
        >
          <span>View Profile</span>
          <ArrowRight size={12} />
        </button>

        <button 
          className="btn btn-outline btn-sm btn-icon"
          onClick={() => onEdit(friend)}
          title="Edit Friend"
          style={{ padding: '8px', color: 'var(--text-secondary)' }}
        >
          <Edit2 size={13} />
        </button>

        <button 
          className="btn btn-outline btn-sm btn-icon"
          onClick={() => onDelete(friend)}
          title="Delete Friend"
          style={{ padding: '8px', color: 'var(--danger)', borderColor: 'rgba(239,68,68,0.2)' }}
        >
          <Trash2 size={13} />
        </button>
      </div>
    </div>
  );
};
export default FriendCard;
