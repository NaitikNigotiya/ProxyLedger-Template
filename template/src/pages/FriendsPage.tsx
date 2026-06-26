import React, { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { UserPlus, Search, Users, Edit2, Trash2 } from 'lucide-react';
import { useFriends } from '../hooks/useFriends';
import { useTransactions } from '../hooks/useTransactions';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { Modal } from '../components/ui/Modal';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { EmptyState } from '../components/ui/EmptyState';
import { collection, query, where, getDocs, writeBatch } from 'firebase/firestore';
import { db } from '../firebase';
import { Friend } from '../types';
import { 
  computeFriendStats, 
  getReliabilityLabel, 
  generateAvatarColor, 
  getInitials 
} from '../lib/utils';
import {
  addFriend,
  updateFriend,
  deleteFriend,
  deleteTransactionsBatch
} from '../lib/firestore';

export const FriendsPage: React.FC = () => {
  const { user } = useAuth();
  const uid = user?.uid || '';
  const navigate = useNavigate();

  // Real-time data hooks
  const { friends } = useFriends(uid);
  const { transactions } = useTransactions(uid);
  const { showToast } = useToast();

  // Search state
  const [searchQuery, setSearchQuery] = useState('');

  // Modals state
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [selectedFriend, setSelectedFriend] = useState<Friend | null>(null);

  // Form states
  const [friendName, setFriendName] = useState('');
  const [inlineError, setInlineError] = useState<string | null>(null);
  const [isActionPending, setIsActionPending] = useState(false);

  // Filter friends by search query in real time
  const filteredFriends = useMemo(() => {
    const queryText = searchQuery.trim().toLowerCase();
    if (!queryText) return friends;
    return friends.filter(f => f.name.toLowerCase().includes(queryText));
  }, [friends, searchQuery]);

  const hasFriends = friends.length > 0;

  // Add friend handler
  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setInlineError(null);
    const trimmedName = friendName.trim();

    if (!trimmedName) {
      setInlineError('Name is required.');
      return;
    }

    // Case-insensitive unique check
    const isDuplicate = friends.some(f => f.name.toLowerCase().trim() === trimmedName.toLowerCase().trim());
    if (isDuplicate) {
      setInlineError('A classmate with this name already exists.');
      return;
    }

    setIsActionPending(true);
    try {
      // 1. Call addFriend(uid, { name, avatarColor: generateAvatarColor() })
      await addFriend(uid, {
        name: trimmedName,
        avatarColor: generateAvatarColor()
      });

      // 2. Show toast "Friend added"
      showToast('Friend added');

      setIsAddOpen(false);
      setFriendName('');
    } catch (err) {
      console.error(err);
      setInlineError('Failed to add friend.');
    } finally {
      setIsActionPending(false);
    }
  };

  // Edit click trigger
  const openEditModal = (friend: Friend) => {
    setSelectedFriend(friend);
    setFriendName(friend.name);
    setInlineError(null);
    setIsEditOpen(true);
  };

  // Edit friend handler
  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFriend) return;
    setInlineError(null);
    const trimmedName = friendName.trim();

    if (!trimmedName) {
      setInlineError('Name is required.');
      return;
    }

    // Case-insensitive unique check excluding current
    const isDuplicate = friends.some(f => f.id !== selectedFriend.id && f.name.toLowerCase().trim() === trimmedName.toLowerCase().trim());
    if (isDuplicate) {
      setInlineError('A classmate with this name already exists.');
      return;
    }

    setIsActionPending(true);
    try {
      // 1. Call updateFriend(uid, friendId, { name })
      await updateFriend(uid, selectedFriend.id, { name: trimmedName });

      // 2. Update friendName in all transactions where friendId matches (batch update)
      const nameChanged = selectedFriend.name !== trimmedName;
      if (nameChanged) {
        const txsRef = collection(db, 'users', uid, 'transactions');
        const q = query(txsRef, where('friendId', '==', selectedFriend.id));
        const snapshot = await getDocs(q);

        if (!snapshot.empty) {
          const batch = writeBatch(db);
          snapshot.docs.forEach(docSnap => {
            batch.update(docSnap.ref, { friendName: trimmedName });
          });
          await batch.commit();
        }
      }

      // 3. Show toast "Friend updated"
      showToast('Friend updated');

      setIsEditOpen(false);
      setSelectedFriend(null);
      setFriendName('');
    } catch (err) {
      console.error(err);
      setInlineError('Failed to update classmate.');
    } finally {
      setIsActionPending(false);
    }
  };

  // Delete click trigger
  const openDeleteModal = (friend: Friend) => {
    setSelectedFriend(friend);
    setIsDeleteOpen(true);
  };

  // Delete confirm handler
  const handleDeleteConfirm = async () => {
    if (!selectedFriend) return;
    setIsActionPending(true);
    const friendId = selectedFriend.id;
    try {
      // 1. deleteFriend(uid, friendId)
      await deleteFriend(uid, friendId);

      // 2. deleteTransactionsBatch for all transactions where friendId matches
      const txsRef = collection(db, 'users', uid, 'transactions');
      const q = query(txsRef, where('friendId', '==', friendId));
      const snapshot = await getDocs(q);
      const txIds = snapshot.docs.map(docSnap => docSnap.id);

      if (txIds.length > 0) {
        await deleteTransactionsBatch(uid, txIds);
      }

      // 3. Show toast "Friend deleted"
      showToast('Friend deleted');

      setIsDeleteOpen(false);
      setSelectedFriend(null);
    } catch (err) {
      console.error(err);
      showToast('Failed to delete friend.');
    } finally {
      setIsActionPending(false);
    }
  };

  return (
    <div style={{ boxSizing: 'border-box' }}>
      {/* Custom responsive CSS overrides for friends page */}
      <style>{`
        .friends-page-grid {
          display: grid;
          grid-template-columns: repeat(4, 1fr);
          gap: 20px;
        }
        @media (max-width: 1200px) {
          .friends-page-grid {
            grid-template-columns: repeat(3, 1fr);
          }
        }
        @media (max-width: 900px) {
          .friends-page-grid {
            grid-template-columns: repeat(2, 1fr);
          }
        }
        @media (max-width: 600px) {
          .friends-page-grid {
            grid-template-columns: 1fr;
          }
        }
        .btn-icon {
          padding: 8px !important;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          border-radius: var(--radius-md);
          color: var(--text-secondary);
          background: transparent;
          border: 1px solid var(--border);
          transition: var(--transition-fast);
          cursor: pointer;
        }
        .btn-icon:hover {
          background-color: var(--primary-light);
          border-color: var(--primary);
          color: var(--primary);
        }
        .btn-icon-danger:hover {
          background-color: var(--danger-light) !important;
          border-color: var(--danger) !important;
          color: var(--danger) !important;
        }
      `}</style>

      {/* Header Row */}
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
        <div>
          <h1 className="page-title" style={{ margin: 0, fontSize: '24px', fontWeight: 800, color: 'var(--text-primary)' }}>Friends</h1>
          <p className="page-subtitle" style={{ margin: '4px 0 0 0', fontSize: '14px', color: 'var(--text-secondary)' }}>
            Track reliability, attendance balances, and exchanges with your classmates.
          </p>
        </div>
        <button className="btn btn-primary" onClick={() => { setFriendName(''); setInlineError(null); setIsAddOpen(true); }}>
          <UserPlus size={16} />
          <span>Add Friend</span>
        </button>
      </div>

      {/* Search Bar - Real-time filtering */}
      {hasFriends && (
        <div style={{ position: 'relative', width: '100%', marginBottom: '24px' }}>
          <Search 
            size={18} 
            style={{ 
              position: 'absolute', 
              left: '14px', 
              top: '50%', 
              transform: 'translateY(-50%)', 
              color: 'var(--text-light)' 
            }} 
          />
          <input 
            type="text" 
            placeholder="Search classmates by name..." 
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{ 
              width: '100%', 
              padding: '12px 16px 12px 42px', 
              fontSize: '14px', 
              backgroundColor: 'var(--card)', 
              border: '1px solid var(--border)', 
              borderRadius: 'var(--radius-md)', 
              color: 'var(--text-primary)', 
              outline: 'none', 
              transition: 'var(--transition-fast)',
              boxSizing: 'border-box'
            }}
            onFocus={(e) => {
              e.target.style.borderColor = 'var(--primary)';
              e.target.style.boxShadow = '0 0 0 4px var(--primary-light)';
            }}
            onBlur={(e) => {
              e.target.style.borderColor = 'var(--border)';
              e.target.style.boxShadow = 'none';
            }}
          />
        </div>
      )}

      {/* Grid or Empty State */}
      {!hasFriends ? (
        <EmptyState
          title="No Friends Yet"
          description="Add friends to start tracking proxy exchanges"
          icon={<Users size={40} style={{ color: 'var(--primary)' }} />}
          actionButton={
            <button className="btn btn-primary" onClick={() => setIsAddOpen(true)}>
              <UserPlus size={16} />
              <span>Add Friend</span>
            </button>
          }
        />
      ) : filteredFriends.length === 0 ? (
        <EmptyState
          title="No Classmates Found"
          description={`We couldn't find any classmate matching "${searchQuery}"`}
          icon={<Search size={40} style={{ color: 'var(--text-light)' }} />}
          actionButton={
            <button className="btn btn-outline" onClick={() => setSearchQuery('')}>
              Clear Search
            </button>
          }
        />
      ) : (
        <div className="friends-page-grid">
          {filteredFriends.map(friend => {
            // Compute classmate standings using the utility helper
            const stats = computeFriendStats(friend.id, transactions);
            const { text: relText, variant: relVariant } = getReliabilityLabel(stats.reliability);

            return (
              <div key={friend.id} className="card card-hover" style={{ display: 'flex', flexDirection: 'column', gap: '16px', height: '100%' }}>
                {/* Top Row: Avatar + Name + Reliability Badge */}
                <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
                  <div style={{
                    width: '48px',
                    height: '48px',
                    borderRadius: '50%',
                    backgroundColor: friend.avatarColor || friend.colorAvatar || '#6C5CE7',
                    color: '#FFFFFF',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '16px',
                    fontWeight: 700,
                    flexShrink: 0
                  }}>
                    {getInitials(friend.name)}
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', minWidth: 0 }}>
                    <h3 style={{ fontSize: '16px', fontWeight: 700, color: 'var(--text-primary)', margin: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {friend.name}
                    </h3>
                    <div style={{ display: 'flex' }}>
                      <span className={`badge badge-${relVariant}`} style={{ fontSize: '10px', padding: '2px 6px' }}>
                        {relText}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Stats Row (Given | Received | Balance) */}
                <div style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(3, 1fr)',
                  textAlign: 'center',
                  padding: '10px 8px',
                  backgroundColor: 'var(--background)',
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid var(--border)',
                  gap: '4px'
                }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                    <span style={{ fontSize: '10px', fontWeight: 600, color: 'var(--text-light)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Given</span>
                    <span style={{ fontSize: '14px', fontWeight: 700, color: 'var(--text-primary)' }}>{stats.given}</span>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', borderLeft: '1px solid var(--border)', borderRight: '1px solid var(--border)' }}>
                    <span style={{ fontSize: '10px', fontWeight: 600, color: 'var(--text-light)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Received</span>
                    <span style={{ fontSize: '14px', fontWeight: 700, color: 'var(--text-primary)' }}>{stats.received}</span>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                    <span style={{ fontSize: '10px', fontWeight: 600, color: 'var(--text-light)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Balance</span>
                    <span 
                      style={{ 
                        fontSize: '14px', 
                        fontWeight: 700,
                        color: stats.balance > 0 ? 'var(--success)' : stats.balance < 0 ? 'var(--danger)' : 'var(--text-secondary)'
                      }}
                    >
                      {stats.balance > 0 ? `+${stats.balance}` : stats.balance}
                    </span>
                  </div>
                </div>

                {/* Reliability progress bar */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12px', fontWeight: 600, color: 'var(--text-secondary)' }}>
                    <span>Reliability</span>
                    <span style={{ color: 'var(--text-primary)', fontWeight: 700 }}>{stats.reliability}%</span>
                  </div>
                  <div style={{ width: '100%', height: '6px', backgroundColor: 'var(--border)', borderRadius: 'var(--radius-full)', overflow: 'hidden' }}>
                    <div style={{
                      width: `${stats.reliability}%`,
                      height: '100%',
                      borderRadius: 'var(--radius-full)',
                      backgroundColor: stats.reliability >= 60 ? 'var(--success)' : stats.reliability >= 35 ? 'var(--warning)' : 'var(--danger)',
                      transition: 'width 0.3s ease'
                    }}></div>
                  </div>
                </div>

                {/* Actions Row */}
                <div style={{ display: 'flex', gap: '8px', marginTop: '16px', alignItems: 'center' }}>
                  <button 
                    className="btn btn-outline btn-sm" 
                    style={{ flex: 1, fontSize: '12px' }}
                    onClick={() => navigate(`/friends/${friend.id}`)}
                  >
                    View Profile
                  </button>
                  <button 
                    className="btn-icon" 
                    onClick={() => openEditModal(friend)}
                    title="Edit Classmate"
                    style={{ width: '32px', height: '32px' }}
                  >
                    <Edit2 size={13} />
                  </button>
                  <button 
                    className="btn-icon btn-icon-danger" 
                    onClick={() => openDeleteModal(friend)}
                    title="Delete Classmate"
                    style={{ width: '32px', height: '32px' }}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add Friend Modal */}
      <Modal
        isOpen={isAddOpen}
        onClose={() => setIsAddOpen(false)}
        title="Add Friend"
        footer={
          <>
            <button className="btn btn-outline" onClick={() => setIsAddOpen(false)} disabled={isActionPending}>
              Cancel
            </button>
            <button className="btn btn-primary" type="submit" form="add-friend-form" disabled={isActionPending}>
              {isActionPending ? 'Adding...' : 'Add Friend'}
            </button>
          </>
        }
      >
        <form id="add-friend-form" onSubmit={handleAddSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div className="form-group">
            <label className="form-label" htmlFor="new-friend-name">Friend Name *</label>
            <input
              id="new-friend-name"
              type="text"
              className="form-control"
              placeholder="e.g. Rahul Sharma"
              value={friendName}
              onChange={e => setFriendName(e.target.value)}
              required
              autoFocus
              disabled={isActionPending}
            />
            {inlineError && <span className="form-error">{inlineError}</span>}
          </div>
        </form>
      </Modal>

      {/* Edit Friend Modal */}
      <Modal
        isOpen={isEditOpen}
        onClose={() => { setIsEditOpen(false); setSelectedFriend(null); }}
        title="Edit Friend"
        footer={
          <>
            <button className="btn btn-outline" onClick={() => { setIsEditOpen(false); setSelectedFriend(null); }} disabled={isActionPending}>
              Cancel
            </button>
            <button className="btn btn-primary" type="submit" form="edit-friend-form" disabled={isActionPending}>
              {isActionPending ? 'Saving...' : 'Save Changes'}
            </button>
          </>
        }
      >
        <form id="edit-friend-form" onSubmit={handleEditSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div className="form-group">
            <label className="form-label" htmlFor="edit-friend-name">Friend Name *</label>
            <input
              id="edit-friend-name"
              type="text"
              className="form-control"
              value={friendName}
              onChange={e => setFriendName(e.target.value)}
              required
              autoFocus
              disabled={isActionPending}
            />
            {inlineError && <span className="form-error">{inlineError}</span>}
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <ConfirmModal
        isOpen={isDeleteOpen}
        onClose={() => { setIsDeleteOpen(false); setSelectedFriend(null); }}
        onConfirm={handleDeleteConfirm}
        title="Delete Friend?"
        message="This will permanently delete this friend and all associated proxy records."
        confirmText={isActionPending ? 'Deleting...' : 'Delete'}
        isDanger={true}
      />
    </div>
  );
};

export default FriendsPage;
