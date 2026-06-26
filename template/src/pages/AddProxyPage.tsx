import React, { useState, useEffect, useMemo } from 'react';
import { PlusCircle, Info } from 'lucide-react';
import { useFriends } from '../hooks/useFriends';
import { useSubjects } from '../hooks/useSubjects';
import { useSemesters } from '../hooks/useSemesters';
import { useSemesterSubjects } from '../hooks/useSemesterSubjects';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { Modal } from '../components/ui/Modal';
import { 
  getLocalDateStr, 
  getActiveSemester, 
  generateAvatarColor 
} from '../lib/utils';
import {
  addTransaction,
  deleteTransaction,
  addFriend
} from '../lib/firestore';

export const AddProxyPage: React.FC = () => {
  const { user } = useAuth();
  const uid = user?.uid || '';

  // Real-time hooks
  const { friends } = useFriends(uid);
  const { subjects } = useSubjects(uid);
  const { semesters } = useSemesters(uid);
  const { semesterSubjects } = useSemesterSubjects(uid);
  const { showToast } = useToast();

  // Form states
  const [date, setDate] = useState(getLocalDateStr());
  const [type, setType] = useState<'Given' | 'Received'>('Given');
  const [friendId, setFriendId] = useState('');
  const [semesterId, setSemesterId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [notes, setNotes] = useState('');

  // Validation errors state
  const [errors, setErrors] = useState<{
    date?: string;
    friend?: string;
    subject?: string;
    semester?: string;
    general?: string;
  }>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Quick Add Friend modal state
  const [isAddFriendOpen, setIsAddFriendOpen] = useState(false);
  const [newFriendName, setNewFriendName] = useState('');
  const [addFriendError, setAddFriendError] = useState<string | null>(null);
  const [isActionPending, setIsActionPending] = useState(false);

  // Set default semester to the active unlocked semester once loaded
  useEffect(() => {
    if (semesters.length > 0 && !semesterId) {
      const active = getActiveSemester(semesters);
      if (active) {
        setSemesterId(active.id);
      }
    }
  }, [semesters, semesterId]);

  // Filter semesters to non-archived ones (locked semesters are still selectable)
  const nonArchivedSemesters = useMemo(() => {
    return semesters.filter(s => !s.isArchived);
  }, [semesters]);

  // Filter subjects to only those assigned to the selected semester
  const assignedSubjects = useMemo(() => {
    if (!semesterId) return [];
    const assignedSubjectIds = semesterSubjects
      .filter(ss => ss.semesterId === semesterId)
      .map(ss => ss.subjectId);
    return subjects.filter(s => assignedSubjectIds.includes(s.id));
  }, [subjects, semesterSubjects, semesterId]);

  // Reset subject selector when semester changes
  useEffect(() => {
    setSubjectId('');
  }, [semesterId]);

  // Reset form helper
  const handleReset = () => {
    setFriendId('');
    setSubjectId('');
    setNotes('');
    setDate(getLocalDateStr());
    setErrors({});
  };

  // Submit handler
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});
    
    // Field-level validation
    const newErrors: typeof errors = {};
    if (!date) newErrors.date = 'Date of class is required.';
    if (!friendId) newErrors.friend = 'Classmate is required.';
    if (!subjectId) newErrors.subject = 'Subject is required.';
    if (!semesterId) newErrors.semester = 'Semester term is required.';

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    setIsSubmitting(true);
    try {
      const selectedFriend = friends.find(f => f.id === friendId);
      const selectedSubject = subjects.find(s => s.id === subjectId);
      const selectedSemester = semesters.find(s => s.id === semesterId);

      const friendName = selectedFriend?.name || 'Classmate';
      const subjectName = selectedSubject?.name || 'Subject';
      const semesterName = selectedSemester?.name || 'Semester';

      // 2. Call addTransaction(uid, { date, friendId, friendName, subjectId, subjectName, semesterId, semesterName, type, notes })
      const newTxId = await addTransaction(uid, {
        date,
        friendId,
        friendName,
        subjectId,
        subjectName,
        semesterId,
        semesterName,
        type,
        notes: notes.trim()
      });

      // 3. Show toast "Proxy logged!" with Undo button (10s)
      showToast('Proxy logged!', {
        duration: 10000,
        undoCallback: async () => {
          try {
            // 4. Undo: call deleteTransaction(uid, newTxId)
            await deleteTransaction(uid, newTxId);
            showToast('Proxy recording undone.');
          } catch (err) {
            console.error(err);
            showToast('Failed to undo proxy.');
          }
        }
      });

      // 5. Reset form (keep semester and type selection)
      setFriendId('');
      setSubjectId('');
      setNotes('');
      setDate(getLocalDateStr());
    } catch (err) {
      console.error(err);
      setErrors({ general: 'Failed to record transaction. Please try again.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Quick Add Friend submission
  const handleQuickAddFriend = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddFriendError(null);
    const trimmed = newFriendName.trim();

    if (!trimmed) {
      setAddFriendError('Name is required.');
      return;
    }

    // Case-insensitive duplicate check
    const isDuplicate = friends.some(f => f.name.toLowerCase().trim() === trimmed.toLowerCase().trim());
    if (isDuplicate) {
      setAddFriendError('A classmate with this name already exists.');
      return;
    }

    setIsActionPending(true);
    try {
      const newId = await addFriend(uid, {
        name: trimmed,
        avatarColor: generateAvatarColor()
      });
      
      showToast('Friend added');
      // Auto-select the newly added friend
      setFriendId(newId);
      setIsAddFriendOpen(false);
      setNewFriendName('');
    } catch (err) {
      console.error(err);
      setAddFriendError('Failed to add friend.');
    } finally {
      setIsActionPending(false);
    }
  };

  return (
    <div style={{ boxSizing: 'border-box', padding: '20px 0' }}>
      <div className="card" style={{ maxWidth: '600px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '24px' }}>
        {/* Header */}
        <div>
          <h2 style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>Log a Proxy</h2>
          <p style={{ fontSize: '13px', color: 'var(--text-secondary)', margin: '4px 0 0 0' }}>
            Record a single proxy attendance entry
          </p>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {/* 1. Date */}
          <div className="form-group">
            <label className="form-label" htmlFor="proxy-date">Date of Class *</label>
            <input
              id="proxy-date"
              type="date"
              className="form-control"
              value={date}
              onChange={e => setDate(e.target.value)}
              disabled={isSubmitting}
            />
            {errors.date && <span className="form-error">{errors.date}</span>}
          </div>

          {/* 2. Type toggle pill group */}
          <div className="form-group">
            <label className="form-label">Proxy Type *</label>
            <div style={{ display: 'flex', gap: '12px' }}>
              <button
                type="button"
                onClick={() => setType('Given')}
                disabled={isSubmitting}
                style={{
                  flex: 1,
                  padding: '12px',
                  borderRadius: 'var(--radius-md)',
                  fontWeight: 700,
                  cursor: 'pointer',
                  textAlign: 'center',
                  border: type === 'Given' ? '1px solid var(--primary)' : '1px solid var(--border)',
                  backgroundColor: type === 'Given' ? 'var(--primary)' : 'var(--background)',
                  color: type === 'Given' ? '#FFFFFF' : 'var(--text-secondary)',
                  boxShadow: type === 'Given' ? 'var(--shadow-md)' : 'none',
                  transition: 'var(--transition-fast)'
                }}
              >
                Given
              </button>
              <button
                type="button"
                onClick={() => setType('Received')}
                disabled={isSubmitting}
                style={{
                  flex: 1,
                  padding: '12px',
                  borderRadius: 'var(--radius-md)',
                  fontWeight: 700,
                  cursor: 'pointer',
                  textAlign: 'center',
                  border: type === 'Received' ? '1px solid var(--primary)' : '1px solid var(--border)',
                  backgroundColor: type === 'Received' ? 'var(--primary)' : 'var(--background)',
                  color: type === 'Received' ? '#FFFFFF' : 'var(--text-secondary)',
                  boxShadow: type === 'Received' ? 'var(--shadow-md)' : 'none',
                  transition: 'var(--transition-fast)'
                }}
              >
                Received
              </button>
            </div>
          </div>

          {/* 3. Friend Selector */}
          <div className="form-group">
            <label className="form-label" htmlFor="proxy-friend">Friend / Classmate *</label>
            <select
              id="proxy-friend"
              className="form-control"
              value={friendId}
              onChange={e => setFriendId(e.target.value)}
              disabled={isSubmitting}
            >
              <option value="" disabled>Select a friend...</option>
              {friends.map(f => (
                <option key={f.id} value={f.id}>{f.name}</option>
              ))}
            </select>
            {errors.friend && <span className="form-error">{errors.friend}</span>}
            <span 
              onClick={() => { if (!isSubmitting) { setNewFriendName(''); setAddFriendError(null); setIsAddFriendOpen(true); } }}
              style={{ 
                fontSize: '12px', 
                color: 'var(--primary)', 
                fontWeight: 600, 
                cursor: 'pointer', 
                alignSelf: 'flex-start',
                marginTop: '4px'
              }}
            >
              + Add new friend
            </span>
          </div>

          {/* 5. Semester Selector */}
          <div className="form-group">
            <label className="form-label" htmlFor="proxy-semester">Semester Term *</label>
            <select
              id="proxy-semester"
              className="form-control"
              value={semesterId}
              onChange={e => setSemesterId(e.target.value)}
              disabled={isSubmitting}
            >
              <option value="" disabled>Select a semester...</option>
              {nonArchivedSemesters.map(sem => (
                <option key={sem.id} value={sem.id}>
                  {sem.isLocked ? `🔒 ${sem.name}` : sem.name}
                </option>
              ))}
            </select>
            {errors.semester && <span className="form-error">{errors.semester}</span>}
          </div>

          {/* 4. Subject Selector (filtered to the selected semester) */}
          <div className="form-group">
            <label className="form-label" htmlFor="proxy-subject">Subject Course *</label>
            <select
              id="proxy-subject"
              className="form-control"
              value={subjectId}
              onChange={e => setSubjectId(e.target.value)}
              disabled={!semesterId || isSubmitting}
            >
              <option value="" disabled>
                {!semesterId ? 'Select a semester first...' : 'Select a subject...'}
              </option>
              {assignedSubjects.map(sub => (
                <option key={sub.id} value={sub.id}>
                  {sub.name} {sub.code ? `(${sub.code})` : ''}
                </option>
              ))}
            </select>
            {errors.subject && <span className="form-error">{errors.subject}</span>}
            {semesterId && assignedSubjects.length === 0 && (
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginTop: '6px', padding: '10px', backgroundColor: 'var(--warning-light)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--warning)' }}>
                <Info size={14} style={{ color: 'var(--warning)', flexShrink: 0 }} />
                <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                  No subjects assigned to this semester. Go to Course Subjects to assign them.
                </span>
              </div>
            )}
          </div>

          {/* 6. Notes */}
          <div className="form-group">
            <label className="form-label" htmlFor="proxy-notes">Notes (Optional)</label>
            <textarea
              id="proxy-notes"
              className="form-control"
              placeholder="Optional notes about this proxy..."
              rows={3}
              value={notes}
              onChange={e => setNotes(e.target.value.substring(0, 200))}
              disabled={isSubmitting}
            />
            <span style={{ fontSize: '11px', color: 'var(--text-light)', textAlign: 'right', display: 'block', marginTop: '4px' }}>
              {notes.length}/200
            </span>
          </div>

          {/* General Errors */}
          {errors.general && <span className="form-error">{errors.general}</span>}

          {/* Submit/Reset Actions */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '10px' }}>
            <button 
              type="submit" 
              className="btn btn-primary" 
              style={{ width: '100%' }}
              disabled={isSubmitting}
            >
              <PlusCircle size={16} />
              <span>{isSubmitting ? 'Logging...' : 'Log Proxy'}</span>
            </button>
            <button 
              type="button" 
              className="btn btn-outline" 
              style={{ width: '100%' }}
              onClick={handleReset}
              disabled={isSubmitting}
            >
              <span>Reset Form</span>
            </button>
          </div>
        </form>
      </div>

      {/* Quick Add Friend Modal */}
      <Modal
        isOpen={isAddFriendOpen}
        onClose={() => setIsAddFriendOpen(false)}
        title="Add Friend"
        footer={
          <>
            <button className="btn btn-outline" onClick={() => setIsAddFriendOpen(false)} disabled={isActionPending}>
              Cancel
            </button>
            <button className="btn btn-primary" type="submit" form="quick-friend-form" disabled={isActionPending}>
              {isActionPending ? 'Adding...' : 'Add Friend'}
            </button>
          </>
        }
      >
        <form id="quick-friend-form" onSubmit={handleQuickAddFriend} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div className="form-group">
            <label className="form-label" htmlFor="quick-friend-name">Friend Name *</label>
            <input
              id="quick-friend-name"
              type="text"
              className="form-control"
              placeholder="e.g. Rahul Sharma"
              value={newFriendName}
              onChange={e => setNewFriendName(e.target.value)}
              required
              autoFocus
              disabled={isActionPending}
            />
            {addFriendError && <span className="form-error">{addFriendError}</span>}
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default AddProxyPage;
