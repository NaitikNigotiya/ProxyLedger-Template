import React, { useMemo, useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { 
  ArrowLeft, 
  PlusCircle, 
  Pencil, 
  Trash, 
  Search, 
  Calendar,
  Activity
} from 'lucide-react';
import { useFriends } from '../hooks/useFriends';
import { useTransactions } from '../hooks/useTransactions';
import { useSubjects } from '../hooks/useSubjects';
import { useSemesters } from '../hooks/useSemesters';
import { useSemesterSubjects } from '../hooks/useSemesterSubjects';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { Modal } from '../components/ui/Modal';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { EmptyState } from '../components/ui/EmptyState';
import { collection, query, where, getDocs, writeBatch } from 'firebase/firestore';
import { db } from '../firebase';
import {
  computeFriendStats,
  getReliabilityLabel,
  getInitials,
  formatDisplayDate,
  getLocalDateStr,
  getActiveSemester
} from '../lib/utils';
import {
  updateFriend,
  deleteFriend,
  deleteTransactionsBatch
} from '../lib/firestore';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  ResponsiveContainer,
  ReferenceLine,
  BarChart,
  Bar
} from 'recharts';

export const FriendProfilePage: React.FC = () => {
  const params = useParams<{ id?: string; friendId?: string }>();
  const friendId = params.friendId || params.id || '';
  const navigate = useNavigate();
  const { user } = useAuth();
  const uid = user?.uid || '';

  // Real-time hooks
  const { friends } = useFriends(uid);
  const { transactions, addTransaction, deleteTransaction } = useTransactions(uid);
  const { subjects } = useSubjects(uid);
  const { semesters } = useSemesters(uid);
  const { semesterSubjects } = useSemesterSubjects(uid);
  const { showToast } = useToast();

  // Find current friend
  const friend = useMemo(() => {
    return friends.find(f => f.id === friendId);
  }, [friends, friendId]);

  // Derived friend-specific transactions
  const friendTransactions = useMemo(() => {
    return transactions.filter(t => t.friendId === friendId);
  }, [transactions, friendId]);

  // Compute friend stats using utility helper
  const stats = useMemo(() => {
    if (!friend) return { given: 0, received: 0, balance: 0, reliability: 50 };
    return computeFriendStats(friend.id, transactions);
  }, [friend, transactions]);

  // Reliability label breakdown
  const { text: relText, variant: relVariant } = useMemo(() => {
    return getReliabilityLabel(stats.reliability);
  }, [stats.reliability]);

  // Timeline Filter State (All / Given / Received)
  const [timelineFilter, setTimelineFilter] = useState<'All' | 'Given' | 'Received'>('All');

  // Modals state
  const [isAddProxyOpen, setIsAddProxyOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);

  // Edit Form states
  const [friendName, setFriendName] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const [isActionPending, setIsActionPending] = useState(false);

  // Add Proxy Form states
  const [addProxyDate, setAddProxyDate] = useState(getLocalDateStr());
  const [addProxyType, setAddProxyType] = useState<'Given' | 'Received'>('Given');
  const [addProxySemesterId, setAddProxySemesterId] = useState('');
  const [addProxySubjectId, setAddProxySubjectId] = useState('');
  const [addProxyNotes, setAddProxyNotes] = useState('');
  const [addProxyErrors, setAddProxyErrors] = useState<{
    date?: string;
    subject?: string;
    semester?: string;
    general?: string;
  }>({});
  const [isAddProxySubmitting, setIsAddProxySubmitting] = useState(false);

  // Default semester to the active semester when loading modal
  useEffect(() => {
    if (semesters.length > 0 && !addProxySemesterId) {
      const active = getActiveSemester(semesters);
      if (active) {
        setAddProxySemesterId(active.id);
      }
    }
  }, [semesters, addProxySemesterId, isAddProxyOpen]);

  // Filter subjects assigned to the selected semester
  const assignedSubjects = useMemo(() => {
    if (!addProxySemesterId) return [];
    const assignedSubjectIds = semesterSubjects
      .filter(ss => ss.semesterId === addProxySemesterId)
      .map(ss => ss.subjectId);
    return subjects.filter(s => assignedSubjectIds.includes(s.id));
  }, [subjects, semesterSubjects, addProxySemesterId]);

  // Reset subject selection when semester changes in Add Proxy modal
  useEffect(() => {
    setAddProxySubjectId('');
  }, [addProxySemesterId]);

  // Reset Add Proxy form fields
  const resetAddProxyForm = () => {
    setAddProxyDate(getLocalDateStr());
    setAddProxyType('Given');
    const active = getActiveSemester(semesters);
    setAddProxySemesterId(active ? active.id : '');
    setAddProxySubjectId('');
    setAddProxyNotes('');
    setAddProxyErrors({});
  };

  // Subject Balance Breakdown calculations (Card 1)
  const subjectBalances = useMemo(() => {
    const data: { 
      [subjectId: string]: { 
        name: string; 
        balance: number; 
        given: number; 
        received: number; 
      } 
    } = {};
    
    friendTransactions.forEach(t => {
      const subId = t.subjectId;
      const subName = t.subjectName || 'Unknown Subject';
      if (!data[subId]) {
        data[subId] = { name: subName, balance: 0, given: 0, received: 0 };
      }
      if (t.type === 'Given') {
        data[subId].given += 1;
        data[subId].balance += 1;
      } else {
        data[subId].received += 1;
        data[subId].balance -= 1;
      }
    });

    return Object.entries(data)
      .map(([id, stats]) => ({ id, ...stats }))
      .sort((a, b) => Math.abs(b.balance) - Math.abs(a.balance));
  }, [friendTransactions]);

  // Timeline list items (Card 2)
  const timelineTransactions = useMemo(() => {
    return [...friendTransactions]
      .filter(t => timelineFilter === 'All' || t.type === timelineFilter)
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [friendTransactions, timelineFilter]);

  // Cumulative running balance trend data (Card 3)
  const trendData = useMemo(() => {
    if (friendTransactions.length === 0) return [];
    
    // Chronological sorting
    const sorted = [...friendTransactions].sort((a, b) => a.date.localeCompare(b.date));
    let runningBalance = 0;
    
    return sorted.map(t => {
      if (t.type === 'Given') {
        runningBalance += 1;
      } else {
        runningBalance -= 1;
      }
      return {
        dateStr: formatDisplayDate(t.date),
        date: t.date,
        balance: runningBalance
      };
    });
  }, [friendTransactions]);

  // Transaction count by subject (Card 4)
  const subjectTransactionData = useMemo(() => {
    const counts: { [subjectId: string]: { subjectName: string; count: number } } = {};
    friendTransactions.forEach(t => {
      const subId = t.subjectId;
      const subName = t.subjectName || 'Unknown';
      if (!counts[subId]) {
        counts[subId] = { subjectName: subName, count: 0 };
      }
      counts[subId].count += 1;
    });
    return Object.values(counts).sort((a, b) => b.count - a.count);
  }, [friendTransactions]);

  // Edit form submission
  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!friend) return;
    setEditError(null);
    const trimmedName = friendName.trim();

    if (!trimmedName) {
      setEditError('Name is required.');
      return;
    }

    const isDuplicate = friends.some(
      f => f.id !== friend.id && f.name.toLowerCase().trim() === trimmedName.toLowerCase().trim()
    );
    if (isDuplicate) {
      setEditError('A classmate with this name already exists.');
      return;
    }

    setIsActionPending(true);
    try {
      await updateFriend(uid, friend.id, { name: trimmedName });

      const nameChanged = friend.name !== trimmedName;
      if (nameChanged) {
        const txsRef = collection(db, 'users', uid, 'transactions');
        const q = query(txsRef, where('friendId', '==', friend.id));
        const snapshot = await getDocs(q);

        if (!snapshot.empty) {
          const batch = writeBatch(db);
          snapshot.docs.forEach(docSnap => {
            batch.update(docSnap.ref, { friendName: trimmedName });
          });
          await batch.commit();
        }
      }

      showToast('Friend updated');
      setIsEditOpen(false);
    } catch (err) {
      console.error(err);
      setEditError('Failed to update classmate.');
    } finally {
      setIsActionPending(false);
    }
  };

  // Delete classmate confirm
  const handleDeleteConfirm = async () => {
    if (!friend) return;
    setIsActionPending(true);
    try {
      await deleteFriend(uid, friend.id);

      const txsRef = collection(db, 'users', uid, 'transactions');
      const q = query(txsRef, where('friendId', '==', friend.id));
      const snapshot = await getDocs(q);
      const txIds = snapshot.docs.map(docSnap => docSnap.id);

      if (txIds.length > 0) {
        await deleteTransactionsBatch(uid, txIds);
      }

      showToast('Friend deleted');
      setIsDeleteOpen(false);
      navigate('/friends');
    } catch (err) {
      console.error(err);
      showToast('Failed to delete friend.');
    } finally {
      setIsActionPending(false);
    }
  };

  // Timeline delete transaction confirm
  const handleDeleteTx = async (txId: string) => {
    if (window.confirm('Are you sure you want to delete this transaction?')) {
      try {
        await deleteTransaction(txId);
        showToast('Transaction deleted');
      } catch (err) {
        console.error(err);
        showToast('Failed to delete transaction');
      }
    }
  };

  // Submit handler for adding a new proxy transaction
  const handleAddProxySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!friend) return;
    setAddProxyErrors({});
    
    const newErrors: typeof addProxyErrors = {};
    if (!addProxyDate) newErrors.date = 'Date of class is required.';
    if (!addProxySubjectId) newErrors.subject = 'Subject is required.';
    if (!addProxySemesterId) newErrors.semester = 'Semester term is required.';

    if (Object.keys(newErrors).length > 0) {
      setAddProxyErrors(newErrors);
      return;
    }

    setIsAddProxySubmitting(true);
    try {
      const selectedSubject = subjects.find(s => s.id === addProxySubjectId);
      const selectedSemester = semesters.find(s => s.id === addProxySemesterId);

      const subjectName = selectedSubject?.name || 'Subject';
      const semesterName = selectedSemester?.name || 'Semester';

      const newTxId = await addTransaction({
        date: addProxyDate,
        friendId: friend.id,
        friendName: friend.name,
        subjectId: addProxySubjectId,
        subjectName,
        semesterId: addProxySemesterId,
        semesterName,
        type: addProxyType,
        notes: addProxyNotes.trim()
      });

      showToast('Proxy logged!', {
        duration: 10000,
        undoCallback: async () => {
          try {
            await deleteTransaction(newTxId);
            showToast('Proxy recording undone.');
          } catch (err) {
            console.error(err);
            showToast('Failed to undo proxy.');
          }
        }
      });

      setIsAddProxyOpen(false);
      resetAddProxyForm();
    } catch (err) {
      console.error(err);
      setAddProxyErrors({ general: 'Failed to log proxy transaction.' });
    } finally {
      setIsAddProxySubmitting(false);
    }
  };

  // Handle case where friend is not found
  if (!friend) {
    return (
      <div className="flex-center" style={{ height: '60vh', flexDirection: 'column', gap: '16px' }}>
        <h3 style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-primary)' }}>Friend not found</h3>
        <button className="btn btn-primary" onClick={() => navigate('/friends')}>
          <ArrowLeft size={16} />
          <span>Back to Friends</span>
        </button>
      </div>
    );
  }

  return (
    <div style={{ boxSizing: 'border-box' }}>
      {/* Local custom styles for the new premium 2-column layout */}
      <style>{`
        .friend-profile-grid {
          display: grid;
          grid-template-columns: 1fr 2fr;
          gap: 24px;
          align-items: start;
        }
        @media (max-width: 900px) {
          .friend-profile-grid {
            grid-template-columns: 1fr;
          }
        }
        .profile-left-column {
          position: sticky;
          top: 24px;
          display: flex;
          flex-direction: column;
          gap: 24px;
        }
        .btn-icon-small {
          padding: 4px !important;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          border-radius: var(--radius-sm);
          color: var(--text-light);
          background: transparent;
          border: 1px solid transparent;
          transition: var(--transition-fast);
          cursor: pointer;
        }
        .btn-icon-small:hover {
          background-color: var(--danger-light);
          border-color: var(--danger-light);
          color: var(--danger);
        }
        .timeline-list {
          position: relative;
          padding-left: 20px;
          border-left: 2px solid var(--border);
          margin-left: 10px;
          display: flex;
          flex-direction: column;
          gap: 20px;
        }
        .timeline-item {
          position: relative;
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          width: 100%;
        }
        .timeline-dot {
          position: absolute;
          left: -25px;
          top: 6px;
          width: 8px;
          height: 8px;
          border-radius: 50%;
        }
      `}</style>

      {/* Breadcrumb Header */}
      <div style={{ marginBottom: '24px' }}>
        <button 
          className="btn btn-outline" 
          style={{ padding: '8px 16px', fontWeight: 600, fontSize: '13px' }}
          onClick={() => navigate('/friends')}
        >
          <ArrowLeft size={14} />
          <span>Back to Friends</span>
        </button>
      </div>

      {/* Main Two-Column Layout */}
      <div className="friend-profile-grid">
        
        {/* LEFT COLUMN: Profile Card & Proxy Balance Trend */}
        <div className="profile-left-column">
          
          {/* Friends Profile Card */}
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            
            {/* Large Avatar */}
            <div style={{
              width: '80px',
              height: '80px',
              borderRadius: '50%',
              backgroundColor: friend.avatarColor || friend.colorAvatar || '#6C5CE7',
              color: '#FFFFFF',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '28px',
              fontWeight: 700,
              boxShadow: 'var(--shadow-sm)',
              margin: '0 auto'
            }}>
              {getInitials(friend.name)}
            </div>

            {/* Name and Reliability Badge */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', alignItems: 'center', textAlign: 'center' }}>
              <h2 style={{ fontSize: '22px', fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>
                {friend.name}
              </h2>
              <span className={`badge badge-${relVariant}`} style={{ fontSize: '11px', padding: '3px 8px' }}>
                {relText}
              </span>
            </div>

            {/* Divider Line */}
            <hr style={{ margin: '8px 0 16px 0', border: 'none', borderTop: '1px solid var(--border)' }} />

            {/* Stats Row: 3 columns aligned horizontally */}
            <div style={{ display: 'flex', justifyContent: 'space-between', textAlign: 'center', width: '100%', marginBottom: '4px' }}>
              <div style={{ flex: 1 }}>
                <span style={{ 
                  fontSize: '10.5px', 
                  fontWeight: 600, 
                  color: 'var(--text-secondary)', 
                  textTransform: 'uppercase', 
                  letterSpacing: '0.05em', 
                  display: 'block', 
                  marginBottom: '8px' 
                }}>
                  Proxies Given
                </span>
                <span style={{ fontSize: '28px', fontWeight: 800, color: 'var(--success)' }}>
                  {stats.given}
                </span>
              </div>
              
              <div style={{ flex: 1 }}>
                <span style={{ 
                  fontSize: '10.5px', 
                  fontWeight: 600, 
                  color: 'var(--text-secondary)', 
                  textTransform: 'uppercase', 
                  letterSpacing: '0.05em', 
                  display: 'block', 
                  marginBottom: '8px' 
                }}>
                  Received
                </span>
                <span style={{ fontSize: '28px', fontWeight: 800, color: 'var(--info)' }}>
                  {stats.received}
                </span>
              </div>
              
              <div style={{ flex: 1 }}>
                <span style={{ 
                  fontSize: '10.5px', 
                  fontWeight: 600, 
                  color: 'var(--text-secondary)', 
                  textTransform: 'uppercase', 
                  letterSpacing: '0.05em', 
                  display: 'block', 
                  marginBottom: '8px' 
                }}>
                  Net Balance
                </span>
                <span style={{ 
                  fontSize: '28px', 
                  fontWeight: 800, 
                  color: stats.balance > 0 ? 'var(--success)' : stats.balance < 0 ? 'var(--danger)' : 'var(--text-secondary)'
                }}>
                  {stats.balance > 0 ? `+${stats.balance}` : stats.balance}
                </span>
              </div>
            </div>

            {/* Divider Line */}
            <hr style={{ margin: '16px 0', border: 'none', borderTop: '1px solid var(--border)' }} />

            {/* Reliability Section */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontWeight: 600, fontSize: '14px', marginBottom: '8px' }}>
              <span style={{ color: 'var(--text-primary)' }}>Reliability Score</span>
              <span style={{ color: stats.reliability >= 60 ? 'var(--success)' : stats.reliability >= 35 ? 'var(--warning)' : 'var(--danger)' }}>
                {stats.reliability}%
              </span>
            </div>

            {/* Progress Bar */}
            <div style={{ width: '100%', height: '8px', backgroundColor: 'var(--border)', borderRadius: 'var(--radius-full)', overflow: 'hidden', marginBottom: '12px' }}>
              <div style={{
                width: `${stats.reliability}%`,
                height: '100%',
                borderRadius: 'var(--radius-full)',
                backgroundColor: stats.reliability >= 60 ? 'var(--success)' : stats.reliability >= 35 ? 'var(--warning)' : 'var(--danger)',
                transition: 'width 0.3s ease'
              }}></div>
            </div>

            {/* Explanation Paragraph */}
            <p style={{ fontSize: '13.5px', color: 'var(--text-secondary)', lineHeight: '1.5', margin: '0 0 16px 0', textAlign: 'left' }}>
              {friend.name}'s reliability score is {stats.reliability}% ({relText}). Reliability Score measures how often this friend helps you compared to how often you help them. A higher score indicates a more reliable proxy partner.
            </p>

            {/* CTA Buttons */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', width: '100%' }}>
              <div style={{ display: 'flex', gap: '12px', width: '100%' }}>
                <button 
                  className="btn btn-primary" 
                  style={{ flex: 1 }}
                  onClick={() => {
                    resetAddProxyForm();
                    setIsAddProxyOpen(true);
                  }}
                >
                  Add Proxy
                </button>
                
                <button 
                  className="btn btn-outline" 
                  style={{ flex: 1 }}
                  onClick={() => {
                    setFriendName(friend.name);
                    setEditError(null);
                    setIsEditOpen(true);
                  }}
                >
                  Edit Friend
                </button>
              </div>

              <button 
                className="btn btn-danger" 
                style={{ width: '100%' }}
                onClick={() => setIsDeleteOpen(true)}
              >
                Delete Friend
              </button>
            </div>

          </div>

          {/* Card 3 — Proxy Balance Trend */}
          <div className="card">
            <h3 className="card-title" style={{ marginBottom: '16px' }}>Proxy Balance Trend</h3>
            {friendTransactions.length === 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '220px', color: 'var(--text-light)', fontStyle: 'italic', textAlign: 'center' }}>
                <Activity size={32} style={{ opacity: 0.5, marginBottom: '8px' }} />
                <span>No transaction activity to show trend</span>
              </div>
            ) : (
              <div style={{ width: '100%', height: 220 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={trendData} margin={{ top: 10, right: 10, left: -25, bottom: 0 }}>
                    <defs>
                      <linearGradient id="colorBalance" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="var(--primary)" stopOpacity={0.2}/>
                        <stop offset="95%" stopColor="var(--primary)" stopOpacity={0.0}/>
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                    <XAxis dataKey="dateStr" stroke="var(--text-light)" fontSize={11} tickLine={false} axisLine={false} />
                    <YAxis stroke="var(--text-light)" fontSize={11} tickLine={false} axisLine={false} allowDecimals={false} />
                    <RechartsTooltip
                      contentStyle={{
                        backgroundColor: 'var(--card)',
                        borderColor: 'var(--border)',
                        borderRadius: 'var(--radius-md)',
                        color: 'var(--text-primary)',
                        fontSize: '12px'
                      }}
                    />
                    <ReferenceLine y={0} stroke="var(--text-light)" strokeDasharray="3 3" />
                    <Area 
                      type="monotone" 
                      dataKey="balance" 
                      stroke="var(--primary)" 
                      fillOpacity={1} 
                      fill="url(#colorBalance)" 
                      strokeWidth={2} 
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

        </div>

        {/* RIGHT COLUMN: 3 stacked cards */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          
          {/* Card 1 — Subject Balance Breakdown */}
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <h3 style={{ fontSize: '18px', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '16px' }}>
              Subject Balance Breakdown
            </h3>
            {subjectBalances.length === 0 ? (
              <div className="card" style={{ color: 'var(--text-light)', fontStyle: 'italic', textAlign: 'center', padding: '24px' }}>
                No subject data yet
              </div>
            ) : (
              <div style={{ 
                display: 'grid', 
                gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', 
                gap: '16px' 
              }}>
                {subjectBalances.map(sb => {
                  const isPositive = sb.balance > 0;
                  const isNegative = sb.balance < 0;
                  return (
                    <div 
                      key={sb.id} 
                      className="card" 
                      style={{ 
                        padding: '16px', 
                        display: 'flex', 
                        flexDirection: 'column', 
                        gap: '12px'
                      }}
                    >
                      {/* Top Row */}
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontSize: '16px', fontWeight: 700, color: 'var(--text-primary)' }}>
                          {sb.name}
                        </span>
                        <span style={{ 
                          fontSize: '16px', 
                          fontWeight: 700, 
                          color: isPositive ? 'var(--success)' : isNegative ? 'var(--danger)' : 'var(--text-secondary)'
                        }}>
                          {isPositive ? `+${sb.balance}` : sb.balance}
                        </span>
                      </div>
                      
                      {/* Bottom Row */}
                      <div style={{ 
                        display: 'flex', 
                        justifyContent: 'space-between', 
                        fontSize: '12px', 
                        color: 'var(--text-secondary)',
                        fontWeight: 500
                      }}>
                        <span>Given: {sb.given}</span>
                        <span>Received: {sb.received}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Card 2 — Proxy Timeline */}
          <div className="card" style={{ height: '360px', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
            {/* Timeline Header Row */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexShrink: 0 }}>
              <h3 className="card-title" style={{ margin: 0 }}>Proxy Timeline</h3>
              
              {/* Filter Pills */}
              <div style={{ 
                display: 'flex', 
                gap: '2px', 
                backgroundColor: 'var(--background)', 
                padding: '2px', 
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--border)'
              }}>
                {(['All', 'Given', 'Received'] as const).map(type => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setTimelineFilter(type)}
                    style={{
                      border: 'none',
                      backgroundColor: timelineFilter === type ? 'var(--card)' : 'transparent',
                      color: timelineFilter === type ? 'var(--primary)' : 'var(--text-secondary)',
                      padding: '4px 10px',
                      fontSize: '12px',
                      fontWeight: 600,
                      borderRadius: 'var(--radius-sm)',
                      cursor: 'pointer',
                      boxShadow: timelineFilter === type ? 'var(--shadow-sm)' : 'none',
                      transition: 'var(--transition-fast)'
                    }}
                  >
                    {type}
                  </button>
                ))}
              </div>
            </div>

            {/* Scrollable list area */}
            <div style={{ flex: 1, overflowY: 'auto', paddingRight: '4px' }}>
              {timelineTransactions.length === 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', color: 'var(--text-light)', fontStyle: 'italic', textAlign: 'center' }}>
                  <Calendar size={32} style={{ opacity: 0.5, marginBottom: '8px' }} />
                  <span>No proxy records found</span>
                </div>
              ) : (
                <div className="timeline-list">
                  {timelineTransactions.map(t => {
                    const semName = t.semesterName || semesters.find(s => s.id === t.semesterId)?.name || 'Semester';
                    return (
                      <div key={t.id} className="timeline-item">
                        {/* Custom Dot */}
                        <div 
                          className="timeline-dot" 
                          style={{ backgroundColor: t.type === 'Given' ? 'var(--primary)' : 'var(--info)' }} 
                        />
                        
                        {/* Timeline Item Details */}
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', flex: 1, minWidth: 0, paddingRight: '12px' }}>
                          <span style={{ fontSize: '12px', color: 'var(--text-secondary)', fontWeight: 500 }}>
                            {formatDisplayDate(t.date)}
                          </span>
                          <div style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-primary)' }}>
                            {t.subjectName}
                            <span style={{ fontSize: '12px', fontWeight: 400, color: 'var(--text-secondary)', marginLeft: '6px' }}>
                              ({semName})
                            </span>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '2px', minWidth: 0 }}>
                            <span className={`badge ${t.type === 'Given' ? 'badge-success' : 'badge-info'}`} style={{ padding: '1px 5px', fontSize: '10px', flexShrink: 0 }}>
                              {t.type}
                            </span>
                            {t.notes && (
                              <span 
                                style={{ 
                                  fontSize: '13px', 
                                  color: 'var(--text-secondary)', 
                                  fontStyle: 'italic', 
                                  overflow: 'hidden', 
                                  textOverflow: 'ellipsis', 
                                  whiteSpace: 'nowrap' 
                                }} 
                                title={t.notes}
                              >
                                {t.notes}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Delete Button */}
                        <button
                          type="button"
                          className="btn-icon-small"
                          onClick={() => handleDeleteTx(t.id)}
                          title="Delete Transaction"
                        >
                          <Trash size={13} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Card 4 — Transactions by Subject */}
          <div className="card">
            <h3 className="card-title" style={{ marginBottom: '16px' }}>Transactions by Subject</h3>
            {friendTransactions.length === 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '220px', color: 'var(--text-light)', fontStyle: 'italic', textAlign: 'center' }}>
                <Search size={32} style={{ opacity: 0.5, marginBottom: '8px' }} />
                <span>No transaction data by subject</span>
              </div>
            ) : (
              <div style={{ width: '100%', height: 220 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart 
                    data={subjectTransactionData} 
                    layout="vertical" 
                    margin={{ top: 10, right: 10, left: -15, bottom: 5 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" horizontal={false} />
                    <XAxis 
                      type="number" 
                      stroke="var(--text-light)" 
                      fontSize={11} 
                      tickLine={false} 
                      axisLine={false} 
                      allowDecimals={false} 
                    />
                    <YAxis 
                      dataKey="subjectName" 
                      type="category" 
                      stroke="var(--text-light)" 
                      fontSize={11} 
                      tickLine={false} 
                      axisLine={false} 
                      width={90} 
                    />
                    <RechartsTooltip
                      contentStyle={{
                        backgroundColor: 'var(--card)',
                        borderColor: 'var(--border)',
                        borderRadius: 'var(--radius-md)',
                        color: 'var(--text-primary)',
                        fontSize: '12px'
                      }}
                    />
                    <Bar 
                      dataKey="count" 
                      fill="var(--primary)" 
                      radius={[0, 4, 4, 0]} 
                      barSize={16} 
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

        </div>
      </div>

      {/* Add Proxy Modal */}
      <Modal
        isOpen={isAddProxyOpen}
        onClose={() => { setIsAddProxyOpen(false); resetAddProxyForm(); }}
        title={`Add Proxy for ${friend.name}`}
        footer={
          <>
            <button 
              className="btn btn-outline" 
              onClick={() => { setIsAddProxyOpen(false); resetAddProxyForm(); }} 
              disabled={isAddProxySubmitting}
            >
              Cancel
            </button>
            <button 
              className="btn btn-primary" 
              type="submit" 
              form="add-proxy-form" 
              disabled={isAddProxySubmitting}
            >
              {isAddProxySubmitting ? 'Logging...' : 'Log Proxy'}
            </button>
          </>
        }
      >
        <form id="add-proxy-form" onSubmit={handleAddProxySubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          
          {/* Classmate Input (Disabled) */}
          <div className="form-group">
            <label className="form-label">Classmate</label>
            <input 
              type="text" 
              className="form-control" 
              value={friend.name} 
              disabled 
              style={{ opacity: 0.7, cursor: 'not-allowed' }} 
            />
          </div>

          {/* Date Picker */}
          <div className="form-group">
            <label className="form-label" htmlFor="add-proxy-date">Date of Class *</label>
            <input
              id="add-proxy-date"
              type="date"
              className="form-control"
              value={addProxyDate}
              onChange={e => setAddProxyDate(e.target.value)}
              required
              disabled={isAddProxySubmitting}
            />
            {addProxyErrors.date && <span className="form-error">{addProxyErrors.date}</span>}
          </div>

          {/* Proxy Type Segment Toggle */}
          <div className="form-group">
            <label className="form-label">Proxy Type *</label>
            <div style={{
              display: 'flex',
              gap: '4px',
              border: '1px solid var(--border)',
              padding: '3px',
              borderRadius: 'var(--radius-md)',
              backgroundColor: 'var(--background)',
              width: '100%'
            }}>
              {(['Given', 'Received'] as const).map(type => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setAddProxyType(type)}
                  disabled={isAddProxySubmitting}
                  style={{
                    flex: 1,
                    padding: '8px 16px',
                    fontSize: '13px',
                    fontWeight: 600,
                    backgroundColor: addProxyType === type ? 'var(--card)' : 'transparent',
                    color: addProxyType === type ? 'var(--primary)' : 'var(--text-secondary)',
                    border: 'none',
                    borderRadius: 'var(--radius-sm)',
                    cursor: isAddProxySubmitting ? 'not-allowed' : 'pointer',
                    boxShadow: addProxyType === type ? 'var(--shadow-sm)' : 'none',
                    transition: 'var(--transition-fast)'
                  }}
                >
                  {type}
                </button>
              ))}
            </div>
          </div>

          {/* Semester Selector */}
          <div className="form-group">
            <label className="form-label" htmlFor="add-proxy-semester">Semester Term *</label>
            <select
              id="add-proxy-semester"
              className="form-control"
              value={addProxySemesterId}
              onChange={e => setAddProxySemesterId(e.target.value)}
              required
              disabled={isAddProxySubmitting}
            >
              <option value="" disabled>Select Semester</option>
              {semesters.filter(s => !s.isArchived).map(s => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
            {addProxyErrors.semester && <span className="form-error">{addProxyErrors.semester}</span>}
          </div>

          {/* Subject Selector (Filtered) */}
          <div className="form-group">
            <label className="form-label" htmlFor="add-proxy-subject">Subject *</label>
            <select
              id="add-proxy-subject"
              className="form-control"
              value={addProxySubjectId}
              onChange={e => setAddProxySubjectId(e.target.value)}
              required
              disabled={!addProxySemesterId || isAddProxySubmitting}
            >
              <option value="" disabled>Select Subject</option>
              {assignedSubjects.map(s => (
                <option key={s.id} value={s.id}>
                  {s.name} {s.code ? `(${s.code})` : ''}
                </option>
              ))}
            </select>
            {!addProxySemesterId && (
              <span className="form-help-text">Please select a semester first to load active subjects.</span>
            )}
            {addProxySemesterId && assignedSubjects.length === 0 && (
              <span className="form-error">No subjects assigned to this semester. Add subjects under Settings.</span>
            )}
            {addProxyErrors.subject && <span className="form-error">{addProxyErrors.subject}</span>}
          </div>

          {/* Notes Textarea */}
          <div className="form-group">
            <label className="form-label" htmlFor="add-proxy-notes">Notes / Remarks</label>
            <textarea
              id="add-proxy-notes"
              className="form-control"
              style={{ minHeight: '80px', resize: 'vertical' }}
              value={addProxyNotes}
              onChange={e => setAddProxyNotes(e.target.value)}
              placeholder="e.g., lecture attendance, lab, stand-in exam..."
              disabled={isAddProxySubmitting}
            />
          </div>

          {addProxyErrors.general && <span className="form-error">{addProxyErrors.general}</span>}

        </form>
      </Modal>

      {/* Edit Friend Modal */}
      <Modal
        isOpen={isEditOpen}
        onClose={() => { setIsEditOpen(false); setEditError(null); }}
        title="Edit Friend"
        footer={
          <>
            <button className="btn btn-outline" onClick={() => { setIsEditOpen(false); setEditError(null); }} disabled={isActionPending}>
              Cancel
            </button>
            <button className="btn btn-primary" type="submit" form="edit-profile-form" disabled={isActionPending}>
              {isActionPending ? 'Saving...' : 'Save Changes'}
            </button>
          </>
        }
      >
        <form id="edit-profile-form" onSubmit={handleEditSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div className="form-group">
            <label className="form-label" htmlFor="edit-profile-name">Friend Name *</label>
            <input
              id="edit-profile-name"
              type="text"
              className="form-control"
              value={friendName}
              onChange={e => setFriendName(e.target.value)}
              required
              autoFocus
              disabled={isActionPending}
            />
            {editError && <span className="form-error">{editError}</span>}
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <ConfirmModal
        isOpen={isDeleteOpen}
        onClose={() => setIsDeleteOpen(false)}
        onConfirm={handleDeleteConfirm}
        title="Delete Friend?"
        message="This will permanently delete this classmate and all associated proxy records."
        confirmText={isActionPending ? 'Deleting...' : 'Delete'}
        isDanger={true}
      />
    </div>
  );
};

export default FriendProfilePage;
