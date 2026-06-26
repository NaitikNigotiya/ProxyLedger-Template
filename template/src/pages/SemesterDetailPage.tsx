import React, { useState, useMemo } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { 
  ChevronLeft, 
  Lock, 
  Unlock, 
  Archive, 
  Trash2, 
  Edit2, 
  X, 
  BookOpen, 
  PlusCircle 
} from 'lucide-react';
import { useSemesters } from '../hooks/useSemesters';
import { useSubjects } from '../hooks/useSubjects';
import { useTransactions } from '../hooks/useTransactions';
import { useSemesterSubjects } from '../hooks/useSemesterSubjects';
import { useFriends } from '../hooks/useFriends';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { formatDisplayDate } from '../lib/utils';
import { collection, query, where, getDocs, writeBatch, doc, deleteDoc } from 'firebase/firestore';
import { db } from '../firebase';

export const SemesterDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const semesterId = id || '';

  const { user } = useAuth();
  const uid = user?.uid || '';

  const navigate = useNavigate();
  const { showToast } = useToast();

  // Load hooks
  const { semesters, updateSemester, deleteSemester } = useSemesters(uid);
  const { subjects, assignSubjectToSemester, unassignSubjectFromSemester } = useSubjects(uid);
  const { transactions } = useTransactions(uid);
  const { semesterSubjects } = useSemesterSubjects(uid);
  const { friends } = useFriends(uid);

  // Find the active semester
  const semester = useMemo(() => {
    return semesters.find(s => s.id === semesterId);
  }, [semesters, semesterId]);

  // Derived state: Subjects assigned to this semester
  const termSubjects = useMemo(() => {
    const assignedSubjectIds = semesterSubjects
      .filter(ss => ss.semesterId === semesterId)
      .map(ss => ss.subjectId);
    return subjects.filter(s => assignedSubjectIds.includes(s.id));
  }, [subjects, semesterSubjects, semesterId]);

  // Derived state: Subjects NOT assigned to this semester
  const availableSubjects = useMemo(() => {
    const assignedSubjectIds = semesterSubjects
      .filter(ss => ss.semesterId === semesterId)
      .map(ss => ss.subjectId);
    return subjects.filter(s => !assignedSubjectIds.includes(s.id));
  }, [subjects, semesterSubjects, semesterId]);

  // Derived state: Transactions logged in this semester
  const termTransactions = useMemo(() => {
    return transactions.filter(t => t.semesterId === semesterId);
  }, [transactions, semesterId]);

  // Modal States
  const [modalType, setModalType] = useState<'edit' | 'lock' | 'archive' | 'deleteSem' | 'addSubject' | 'deleteTx' | null>(null);
  const [selectedTxId, setSelectedTxId] = useState<string | null>(null);

  // Form & Error States
  const [semesterName, setSemesterName] = useState('');
  const [inlineError, setInlineError] = useState<string | null>(null);
  const [selectedSubjectIds, setSelectedSubjectIds] = useState<string[]>([]);
  const [isActionPending, setIsActionPending] = useState(false);

  if (!semester) {
    return (
      <div className="flex-center" style={{ height: '60vh', flexDirection: 'column', gap: '16px' }}>
        <h3 style={{ fontSize: '18px', fontWeight: 700 }}>Semester Term Not Found</h3>
        <button className="btn btn-primary" onClick={() => navigate('/semesters')}>
          Return to Semesters
        </button>
      </div>
    );
  }

  const isReadOnly = semester.isLocked === true || semester.isArchived === true;

  // Initials generator
  const getInitials = (name: string) => {
    if (!name) return '?';
    return name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map(word => word[0])
      .join('')
      .toUpperCase();
  };

  // --- RENAME SUBMIT ---
  const handleRenameSemester = async (e: React.FormEvent) => {
    e.preventDefault();
    setInlineError(null);
    const trimmedName = semesterName.trim();
    if (!trimmedName) return;

    const duplicate = semesters.some(s => 
      s.name.toLowerCase().trim() === trimmedName.toLowerCase().trim() && s.id !== semesterId
    );

    if (duplicate) {
      setInlineError('A semester with this name already exists.');
      return;
    }

    setIsActionPending(true);
    try {
      await updateSemester(semesterId, { name: trimmedName });
      showToast(`Semester renamed to "${trimmedName}".`);
      closeModal();
    } catch (error) {
      console.error(error);
      setInlineError('Failed to rename semester.');
    } finally {
      setIsActionPending(false);
    }
  };

  // --- LOCK/UNLOCK SUBMIT ---
  const handleToggleLock = async () => {
    setIsActionPending(true);
    try {
      const nextLock = !semester.isLocked;
      await updateSemester(semesterId, { isLocked: nextLock });
      showToast(`Semester "${semester.name}" ${nextLock ? 'locked' : 'unlocked'}.`);
      closeModal();
    } catch (error) {
      console.error(error);
      showToast('Failed to update lock state.');
    } finally {
      setIsActionPending(false);
    }
  };

  // --- ARCHIVE SUBMIT ---
  const handleArchiveSemester = async () => {
    setIsActionPending(true);
    try {
      await updateSemester(semesterId, { isArchived: true, isLocked: true });
      showToast(`Semester "${semester.name}" archived.`);
      closeModal();
    } catch (error) {
      console.error(error);
      showToast('Failed to archive semester.');
    } finally {
      setIsActionPending(false);
    }
  };

  // --- DELETE (CASCADE) SUBMIT ---
  const handleDeleteSemester = async () => {
    if (!uid) return;
    setIsActionPending(true);
    try {
      // 1. Delete semester doc
      await deleteSemester(semesterId);

      // 2. Cascade delete semesterSubject associations
      const semSubsRef = collection(db, 'users', uid, 'semesterSubjects');
      const semSubsQuery = query(semSubsRef, where('semesterId', '==', semesterId));
      const semSubsSnapshot = await getDocs(semSubsQuery);

      // 3. Cascade delete associated transactions
      const txsRef = collection(db, 'users', uid, 'transactions');
      const txsQuery = query(txsRef, where('semesterId', '==', semesterId));
      const txsSnapshot = await getDocs(txsQuery);

      const batch = writeBatch(db);
      semSubsSnapshot.docs.forEach(docSnap => batch.delete(docSnap.ref));
      txsSnapshot.docs.forEach(docSnap => batch.delete(docSnap.ref));
      await batch.commit();

      showToast('Semester deleted');
      navigate('/semesters');
    } catch (error) {
      console.error(error);
      showToast('Failed to delete semester.');
    } finally {
      setIsActionPending(false);
    }
  };

  // --- ASSIGN SUBJECTS SUBMIT ---
  const handleAddSubjects = async () => {
    if (selectedSubjectIds.length === 0) return;
    setIsActionPending(true);
    try {
      const promises = selectedSubjectIds.map(subId => assignSubjectToSemester(subId, semesterId));
      await Promise.all(promises);
      showToast(`${selectedSubjectIds.length} course(s) assigned successfully.`);
      closeModal();
    } catch (error) {
      console.error(error);
      showToast('Failed to assign courses.');
    } finally {
      setIsActionPending(false);
    }
  };

  // --- UNASSIGN SUBJECT SUBMIT ---
  const handleRemoveSubject = async (subId: string) => {
    if (isReadOnly) return;
    
    // Check if there are active transactions for this subject in this semester
    const hasTxs = transactions.some(t => t.semesterId === semesterId && t.subjectId === subId);
    if (hasTxs) {
      alert('Cannot remove course: Attendance logs exist for this course in this semester. Delete the logs first.');
      return;
    }

    if (confirm('Remove this subject course from this semester?')) {
      try {
        await unassignSubjectFromSemester(subId, semesterId);
        showToast('Course removed from this semester.');
      } catch (error) {
        console.error(error);
        showToast('Failed to remove course.');
      }
    }
  };

  // --- DELETE TRANSACTION SUBMIT ---
  const handleDeleteTx = async () => {
    if (!selectedTxId || !uid) return;
    setIsActionPending(true);
    try {
      const docRef = doc(db, 'users', uid, 'transactions', selectedTxId);
      await deleteDoc(docRef);
      showToast('Transaction deleted successfully.');
      closeModal();
    } catch (error) {
      console.error(error);
      showToast('Failed to delete transaction.');
    } finally {
      setIsActionPending(false);
    }
  };

  // --- MODAL UTILS ---
  const openEditModal = () => {
    setSemesterName(semester.name);
    setInlineError(null);
    setModalType('edit');
  };

  const openLockModal = () => setModalType('lock');
  const openArchiveModal = () => setModalType('archive');
  const openDeleteSemModal = () => setModalType('deleteSem');
  
  const openAddSubjectModal = () => {
    setSelectedSubjectIds([]);
    setModalType('addSubject');
  };

  const openDeleteTxModal = (txId: string) => {
    setSelectedTxId(txId);
    setModalType('deleteTx');
  };

  const closeModal = () => {
    setModalType(null);
    setSelectedTxId(null);
    setSemesterName('');
    setInlineError(null);
    setSelectedSubjectIds([]);
  };

  const handleToggleCheckbox = (subId: string) => {
    setSelectedSubjectIds(prev => 
      prev.includes(subId) ? prev.filter(id => id !== subId) : [...prev, subId]
    );
  };

  return (
    <div style={{ boxSizing: 'border-box' }}>
      <style>{`
        .sem-detail-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 24px;
          flex-wrap: wrap;
          gap: 16px;
        }

        .sem-detail-actions {
          display: flex;
          gap: 8px;
          flex-wrap: wrap;
        }

        /* 2-Column Responsive Layout for sections */
        .sem-detail-grid {
          display: grid;
          grid-template-columns: 35% 65%;
          gap: 24px;
          align-items: start;
        }

        @media (max-width: 1024px) {
          .sem-detail-grid {
            grid-template-columns: 1fr;
          }
        }

        .section-header-flex {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 16px;
        }

        .section-title {
          font-size: 16px;
          font-weight: 700;
          color: var(--text-primary);
          margin: 0;
        }

        /* Subjects Sub-Grid */
        .subjects-grid {
          display: flex;
          flex-direction: column;
          gap: 12px;
        }

        .subject-detail-card {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: 14px 16px;
          background-color: var(--card);
          border: 1px solid var(--border);
          border-radius: var(--radius-md);
          box-sizing: border-box;
          transition: var(--transition-fast);
        }

        .subject-detail-card:hover {
          border-color: var(--border-focus);
        }

        .subject-detail-name {
          font-size: 14px;
          font-weight: 700;
          color: var(--text-primary);
        }

        .subject-detail-code {
          font-size: 10px;
          background-color: var(--primary-light);
          color: var(--primary);
          padding: 2px 6px;
          border-radius: var(--radius-sm);
          font-weight: 600;
          margin-left: 8px;
        }

        .subject-detail-count {
          font-size: 12px;
          color: var(--text-secondary);
          font-weight: 600;
          margin-top: 2px;
          display: block;
        }

        /* Checkbox Modal Item */
        .subject-checkbox-item {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 12px 16px;
          background-color: var(--background);
          border: 1px solid var(--border);
          border-radius: var(--radius-md);
          cursor: pointer;
          transition: var(--transition-fast);
          box-sizing: border-box;
        }

        .subject-checkbox-item:hover {
          border-color: var(--primary);
        }

        .checkbox-label-group {
          display: flex;
          align-items: center;
          gap: 12px;
        }

        .custom-checkbox {
          width: 18px;
          height: 18px;
          accent-color: var(--primary);
          cursor: pointer;
        }
      `}</style>

      {/* Header bar */}
      <div className="sem-detail-header">
        <button 
          className="btn btn-outline btn-sm" 
          onClick={() => navigate('/semesters')}
          style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}
        >
          <ChevronLeft size={14} />
          <span>Back</span>
        </button>

        <div className="sem-detail-actions">
          {/* Rename */}
          <button 
            className="btn btn-outline btn-sm" 
            onClick={openEditModal}
            disabled={isReadOnly}
          >
            <Edit2 size={12} />
            <span>Rename</span>
          </button>

          {/* Lock/Unlock */}
          <button 
            className="btn btn-outline btn-sm" 
            onClick={openLockModal}
            disabled={semester.isArchived}
          >
            {semester.isLocked ? <Unlock size={12} /> : <Lock size={12} />}
            <span>{semester.isLocked ? 'Unlock Term' : 'Lock Term'}</span>
          </button>

          {/* Archive */}
          {!semester.isArchived && (
            <button 
              className="btn btn-outline btn-sm" 
              onClick={openArchiveModal}
              disabled={semester.isLocked}
            >
              <Archive size={12} />
              <span>Archive</span>
            </button>
          )}

          {/* Delete */}
          <button 
            className="btn btn-danger btn-sm" 
            onClick={openDeleteSemModal}
            disabled={semester.isArchived}
          >
            <Trash2 size={12} />
            <span>Delete</span>
          </button>
        </div>
      </div>

      {/* Semester Header Card banner */}
      <div 
        className="card" 
        style={{ 
          display: 'flex', 
          justifyContent: 'space-between', 
          alignItems: 'center', 
          flexWrap: 'wrap', 
          gap: '16px', 
          marginBottom: '24px',
          opacity: semester.isLocked ? 0.8 : 1
        }}
      >
        <div>
          <div style={{ display: 'flex', gap: '8px', marginBottom: '6px' }}>
            {semester.isArchived ? (
              <span className="status-chip badge-neutral">Archived</span>
            ) : (
              <span className="status-chip badge-success">Active Semester</span>
            )}
            {semester.isLocked && (
              <span className="status-chip badge-warning">
                <Lock size={10} />
                <span>Locked (Read-Only)</span>
              </span>
            )}
          </div>
          <h2 style={{ fontSize: '24px', fontWeight: 700, margin: 0 }}>{semester.name}</h2>
        </div>

        <div style={{ display: 'flex', gap: '24px' }}>
          <div style={{ textAlign: 'right' }}>
            <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Standing Balance</span>
            <h3 
              className={semester.balance && semester.balance > 0 ? 'text-success' : semester.balance && semester.balance < 0 ? 'text-danger' : ''} 
              style={{ fontSize: '22px', fontWeight: 800, margin: '4px 0 0 0', lineHeight: 1 }}
            >
              {semester.balance && semester.balance > 0 ? `+${semester.balance}` : semester.balance || 0}
            </h3>
          </div>
        </div>
      </div>

      {/* Main Grid Content */}
      <div className="sem-detail-grid">
        
        {/* Left Column: Subjects Section */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div className="section-header-flex">
              <h3 className="section-title">Subjects in this Semester</h3>
              {!isReadOnly && (
                <button 
                  className="btn btn-outline btn-sm"
                  onClick={openAddSubjectModal}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                >
                  <span>Add Subject</span>
                </button>
              )}
            </div>

            {termSubjects.length === 0 ? (
              <div style={{ padding: '32px 16px', textAlign: 'center', color: 'var(--text-secondary)', fontSize: '13px' }}>
                No subjects mapped to this semester. Click "Add Subject" to map your courses.
              </div>
            ) : (
              <div className="subjects-grid">
                {termSubjects.map(sub => {
                  const txCount = termTransactions.filter(t => t.subjectId === sub.id).length;

                  return (
                    <div key={sub.id} className="subject-detail-card">
                      <div className="subject-info">
                        <div className="subject-name-row">
                          <span className="subject-detail-name">{sub.name}</span>
                          {sub.code && <span className="subject-detail-code">{sub.code}</span>}
                        </div>
                        <span className="subject-detail-count">{txCount} proxy logs</span>
                      </div>

                      {!isReadOnly && (
                        <button
                          className="btn btn-outline btn-sm btn-icon"
                          onClick={() => handleRemoveSubject(sub.id)}
                          style={{ color: 'var(--danger)', borderColor: 'rgba(239, 68, 68, 0.2)', padding: '6px' }}
                          title="Remove from Semester"
                        >
                          <X size={12} />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Transactions Ledger Section */}
        <div className="card table-card" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div className="card-header-flex">
            <h3 className="section-title">Transactions in this Semester</h3>
            <span className="badge badge-neutral">{termTransactions.length} logs</span>
          </div>

          {termTransactions.length === 0 ? (
            <div style={{ padding: '64px 24px', textAlign: 'center', color: 'var(--text-secondary)', fontSize: '13px' }}>
              No transactions recorded for this semester yet.
            </div>
          ) : (
            <div className="table-container">
              <table className="custom-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Friend</th>
                    <th>Subject</th>
                    <th>Type</th>
                    <th>Notes</th>
                    {!isReadOnly && <th style={{ textAlign: 'right' }}>Actions</th>}
                  </tr>
                </thead>
                <tbody>
                  {termTransactions.map((t) => {
                    const friend = friends.find(f => f.id === t.friendId);
                    const friendColor = friend?.avatarColor || friend?.colorAvatar || 'var(--primary-light)';

                    return (
                      <tr key={t.id}>
                        <td>{formatDisplayDate(t.date)}</td>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            {friend?.photoURL ? (
                              <img 
                                src={friend.photoURL} 
                                alt={t.friendName} 
                                className="avatar-circle avatar-sm"
                              />
                            ) : (
                              <div 
                                className="avatar-circle avatar-sm"
                                style={{ 
                                  backgroundColor: friendColor, 
                                  color: friendColor.startsWith('#') ? '#ffffff' : 'var(--primary)',
                                  fontWeight: 700 
                                }}
                              >
                                {getInitials(t.friendName)}
                              </div>
                            )}
                            <span style={{ fontWeight: 600 }}>{t.friendName}</span>
                          </div>
                        </td>
                        <td>{t.subjectName}</td>
                        <td>
                          <span className={`badge ${t.type === 'Given' ? 'badge-primary' : 'badge-info'}`}>
                            {t.type}
                          </span>
                        </td>
                        <td style={{ fontSize: '13px', color: 'var(--text-secondary)', fontStyle: t.notes ? 'normal' : 'italic' }}>
                          {t.notes || 'No comments'}
                        </td>
                        {!isReadOnly && (
                          <td style={{ textAlign: 'right' }}>
                            <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                              <Link 
                                to={`/history?editTxId=${t.id}`}
                                className="btn btn-outline btn-sm btn-icon"
                                style={{ padding: '6px' }}
                                title="Edit Record"
                              >
                                <Edit2 size={12} />
                              </Link>
                              <button 
                                className="btn btn-outline btn-sm btn-icon"
                                onClick={() => openDeleteTxModal(t.id)}
                                style={{ color: 'var(--danger)', borderColor: 'rgba(239,68,68,0.2)', padding: '6px' }}
                                title="Delete Record"
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

      </div>

      {/* ========================================================================= */}
      {/* INLINE MODALS                                                             */}
      {/* ========================================================================= */}

      {/* 1. Rename Semester Modal */}
      {modalType === 'edit' && (
        <div className="inline-modal-backdrop" onClick={closeModal}>
          <div className="inline-modal-card" onClick={e => e.stopPropagation()}>
            <h3 className="inline-modal-title">Rename Semester</h3>
            <form onSubmit={handleRenameSemester} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div className="form-group">
                <label className="form-label" htmlFor="rename-sem-field">Semester Name</label>
                <input
                  id="rename-sem-field"
                  type="text"
                  className="form-control"
                  value={semesterName}
                  onChange={e => setSemesterName(e.target.value)}
                  required
                  autoFocus
                  disabled={isActionPending}
                />
                {inlineError && <span className="form-error">{inlineError}</span>}
              </div>

              <div className="inline-modal-actions">
                <button 
                  type="button" 
                  className="btn btn-outline" 
                  onClick={closeModal}
                  disabled={isActionPending}
                >
                  Cancel
                </button>
                <button 
                  type="submit" 
                  className="btn btn-primary"
                  disabled={isActionPending}
                >
                  {isActionPending ? 'Saving...' : 'Save'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 2. Lock/Unlock Confirm Modal */}
      {modalType === 'lock' && (
        <div className="inline-modal-backdrop" onClick={closeModal}>
          <div className="inline-modal-card" onClick={e => e.stopPropagation()}>
            <h3 className="inline-modal-title">
              {semester.isLocked ? 'Unlock Semester?' : 'Lock Semester?'}
            </h3>
            <p className="inline-modal-text">
              {semester.isLocked
                ? 'Unlock this semester? This will allow modifications again.'
                : 'Lock this semester? This prevents future modifications.'}
            </p>
            <div className="inline-modal-actions">
              <button 
                className="btn btn-outline" 
                onClick={closeModal}
                disabled={isActionPending}
              >
                Cancel
              </button>
              <button 
                className="btn btn-primary" 
                onClick={handleToggleLock}
                disabled={isActionPending}
              >
                {isActionPending ? 'Processing...' : 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 3. Archive Confirm Modal */}
      {modalType === 'archive' && (
        <div className="inline-modal-backdrop" onClick={closeModal}>
          <div className="inline-modal-card" onClick={e => e.stopPropagation()}>
            <h3 className="inline-modal-title">Archive Semester?</h3>
            <p className="inline-modal-text">
              Archive this semester? It will become permanently read-only and move to the Archive page.
            </p>
            <div className="inline-modal-actions">
              <button 
                className="btn btn-outline" 
                onClick={closeModal}
                disabled={isActionPending}
              >
                Cancel
              </button>
              <button 
                className="btn btn-primary" 
                onClick={handleArchiveSemester}
                disabled={isActionPending}
              >
                {isActionPending ? 'Archiving...' : 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 4. Delete Semester Confirm Modal */}
      {modalType === 'deleteSem' && (
        <div className="inline-modal-backdrop" onClick={closeModal}>
          <div className="inline-modal-card" onClick={e => e.stopPropagation()}>
            <h3 className="inline-modal-title" style={{ color: 'var(--danger)' }}>Delete Semester?</h3>
            <p className="inline-modal-text">
              This will permanently delete the semester, remove all its subject assignments, and delete all associated transactions. This cannot be undone.
            </p>
            <div className="inline-modal-actions">
              <button 
                className="btn btn-outline" 
                onClick={closeModal}
                disabled={isActionPending}
              >
                Cancel
              </button>
              <button 
                className="btn btn-danger" 
                onClick={handleDeleteSemester}
                disabled={isActionPending}
              >
                {isActionPending ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 5. Delete Transaction Confirm Modal */}
      {modalType === 'deleteTx' && (
        <div className="inline-modal-backdrop" onClick={closeModal}>
          <div className="inline-modal-card" onClick={e => e.stopPropagation()}>
            <h3 className="inline-modal-title" style={{ color: 'var(--danger)' }}>Delete Attendance Record?</h3>
            <p className="inline-modal-text">
              Are you sure you want to permanently delete this proxy record? The balances of the associated classmate will be updated.
            </p>
            <div className="inline-modal-actions">
              <button 
                className="btn btn-outline" 
                onClick={closeModal}
                disabled={isActionPending}
              >
                Cancel
              </button>
              <button 
                className="btn btn-danger" 
                onClick={handleDeleteTx}
                disabled={isActionPending}
              >
                {isActionPending ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 6. Add Subject to Semester Modal (with checkboxes) */}
      {modalType === 'addSubject' && (
        <div className="inline-modal-backdrop" onClick={closeModal}>
          <div className="inline-modal-card" style={{ maxWidth: '480px' }} onClick={e => e.stopPropagation()}>
            <h3 className="inline-modal-title">Add Subjects to Semester</h3>
            <p className="inline-modal-text" style={{ marginBottom: '12px' }}>
              Select the subject courses to assign to this semester term:
            </p>

            <div style={{ maxHeight: '240px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '20px' }}>
              {availableSubjects.map(sub => {
                const isChecked = selectedSubjectIds.includes(sub.id);
                return (
                  <div 
                    key={sub.id}
                    className="subject-checkbox-item"
                    onClick={() => handleToggleCheckbox(sub.id)}
                  >
                    <div className="checkbox-label-group">
                      <input 
                        type="checkbox" 
                        className="custom-checkbox"
                        checked={isChecked}
                        onChange={() => {}} // handled by parent div click
                        disabled={isActionPending}
                      />
                      <span style={{ fontWeight: 600, fontSize: '14px' }}>{sub.name}</span>
                      {sub.code && <span className="subject-detail-code" style={{ margin: 0 }}>{sub.code}</span>}
                    </div>
                  </div>
                );
              })}

              {availableSubjects.length === 0 && (
                <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-secondary)', fontSize: '13px' }}>
                  All subjects in your directory are already assigned to this semester.
                </div>
              )}
            </div>

            <div className="inline-modal-actions">
              <button 
                className="btn btn-outline" 
                onClick={closeModal}
                disabled={isActionPending}
              >
                Cancel
              </button>
              <button 
                className="btn btn-primary" 
                onClick={handleAddSubjects}
                disabled={isActionPending || selectedSubjectIds.length === 0}
              >
                {isActionPending ? 'Assigning...' : 'Assign Courses'}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

export default SemesterDetailPage;
