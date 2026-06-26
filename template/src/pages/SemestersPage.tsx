import React, { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  PlusCircle, 
  Lock, 
  Unlock, 
  Archive, 
  Trash2, 
  Edit2, 
  Layers, 
  GraduationCap 
} from 'lucide-react';
import { useSemesters } from '../hooks/useSemesters';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { collection, query, where, getDocs, writeBatch } from 'firebase/firestore';
import { db } from '../firebase';
import { Semester } from '../types';

export const SemestersPage: React.FC = () => {
  const { user } = useAuth();
  const uid = user?.uid || '';

  const { semesters, addSemester, updateSemester, deleteSemester } = useSemesters(uid);
  const navigate = useNavigate();
  const { showToast } = useToast();

  // Filter out archived semesters (they go to the Archive page)
  const activeSemesters = useMemo(() => {
    return semesters.filter(s => !s.isArchived);
  }, [semesters]);

  // Modal States
  const [modalType, setModalType] = useState<'add' | 'edit' | 'lock' | 'archive' | 'delete' | null>(null);
  const [selectedSemester, setSelectedSemester] = useState<Semester | null>(null);

  // Form & Error States
  const [semesterName, setSemesterName] = useState('');
  const [inlineError, setInlineError] = useState<string | null>(null);
  const [isActionPending, setIsActionPending] = useState(false);

  // --- ADD/EDIT SUBMIT ---
  const handleSaveSemester = async (e: React.FormEvent) => {
    e.preventDefault();
    setInlineError(null);
    const trimmedName = semesterName.trim();
    if (!trimmedName) return;

    // Unique check against existing semesters
    const duplicate = semesters.some(s => 
      s.name.toLowerCase().trim() === trimmedName.toLowerCase().trim() &&
      (modalType === 'add' || (selectedSemester && s.id !== selectedSemester.id))
    );

    if (duplicate) {
      setInlineError('A semester with this name already exists.');
      return;
    }

    setIsActionPending(true);
    try {
      if (modalType === 'add') {
        await addSemester({ name: trimmedName, order: semesters.length + 1 });
        showToast(`Semester "${trimmedName}" created successfully.`);
      } else if (modalType === 'edit' && selectedSemester) {
        await updateSemester(selectedSemester.id, { name: trimmedName });
        showToast(`Semester renamed to "${trimmedName}".`);
      }
      closeModal();
    } catch (error) {
      console.error(error);
      setInlineError('Failed to save semester. Please try again.');
    } finally {
      setIsActionPending(false);
    }
  };

  // --- LOCK/UNLOCK SUBMIT ---
  const handleToggleLock = async () => {
    if (!selectedSemester) return;
    setIsActionPending(true);
    try {
      const nextLockState = !selectedSemester.isLocked;
      await updateSemester(selectedSemester.id, { isLocked: nextLockState });
      showToast(`Semester "${selectedSemester.name}" ${nextLockState ? 'locked' : 'unlocked'} successfully.`);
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
    if (!selectedSemester) return;
    setIsActionPending(true);
    try {
      // Archive implies locked
      await updateSemester(selectedSemester.id, { isArchived: true, isLocked: true });
      showToast(`Semester "${selectedSemester.name}" archived successfully.`);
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
    if (!selectedSemester || !uid) return;
    setIsActionPending(true);
    const semId = selectedSemester.id;
    const semName = selectedSemester.name;
    try {
      // 1. Delete semester doc
      await deleteSemester(semId);

      // 2. Cascade delete semesterSubject associations
      const semSubsRef = collection(db, 'users', uid, 'semesterSubjects');
      const semSubsQuery = query(semSubsRef, where('semesterId', '==', semId));
      const semSubsSnapshot = await getDocs(semSubsQuery);

      // 3. Cascade delete associated transactions
      const txsRef = collection(db, 'users', uid, 'transactions');
      const txsQuery = query(txsRef, where('semesterId', '==', semId));
      const txsSnapshot = await getDocs(txsQuery);

      const batch = writeBatch(db);
      semSubsSnapshot.docs.forEach(docSnap => batch.delete(docSnap.ref));
      txsSnapshot.docs.forEach(docSnap => batch.delete(docSnap.ref));
      await batch.commit();

      showToast(`Semester "${semName}" and all associated logs deleted.`);
      closeModal();
    } catch (error) {
      console.error(error);
      showToast('Failed to delete semester.');
    } finally {
      setIsActionPending(false);
    }
  };

  // --- MODAL UTILS ---
  const openAddModal = () => {
    setSemesterName('');
    setInlineError(null);
    setModalType('add');
  };

  const openEditModal = (sem: Semester) => {
    setSelectedSemester(sem);
    setSemesterName(sem.name);
    setInlineError(null);
    setModalType('edit');
  };

  const openLockModal = (sem: Semester) => {
    setSelectedSemester(sem);
    setModalType('lock');
  };

  const openArchiveModal = (sem: Semester) => {
    setSelectedSemester(sem);
    setModalType('archive');
  };

  const openDeleteModal = (sem: Semester) => {
    setSelectedSemester(sem);
    setModalType('delete');
  };

  const closeModal = () => {
    setModalType(null);
    setSelectedSemester(null);
    setSemesterName('');
    setInlineError(null);
  };

  return (
    <div style={{ boxSizing: 'border-box' }}>
      <style>{`
        .semesters-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 24px;
          flex-wrap: wrap;
          gap: 16px;
        }

        .semesters-subtitle {
          font-size: 13px;
          color: var(--text-secondary);
          margin-top: 4px;
          font-weight: 500;
        }

        /* 2-Column Responsive Grid */
        .semesters-grid {
          display: grid;
          grid-template-columns: repeat(2, 1fr);
          gap: 20px;
        }

        @media (max-width: 768px) {
          .semesters-grid {
            grid-template-columns: 1fr;
          }
        }

        .semester-card-top {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          gap: 12px;
        }

        .semester-title {
          font-size: 18px;
          font-weight: 700;
          color: var(--text-primary);
          margin: 0;
          line-height: 1.3;
        }

        .semester-chips-row {
          display: flex;
          flex-wrap: wrap;
          gap: 6px;
          margin-top: 6px;
        }

        .status-chip {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: 3px 8px;
          font-size: 11px;
          font-weight: 600;
          border-radius: var(--radius-full);
        }

        /* 3-Column Stats Grid */
        .semester-stats-grid {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 10px;
          background-color: var(--background);
          border: 1px solid var(--border);
          border-radius: var(--radius-md);
          padding: 12px;
          margin-top: 16px;
          text-align: center;
          box-sizing: border-box;
        }

        .sem-stat-column {
          display: flex;
          flex-direction: column;
          gap: 2px;
        }

        .sem-stat-val {
          font-size: 15px;
          font-weight: 700;
          color: var(--text-primary);
        }

        .sem-stat-lbl {
          font-size: 10px;
          color: var(--text-secondary);
          font-weight: 600;
          text-transform: uppercase;
          letter-spacing: 0.02em;
        }

        .semester-actions-row {
          display: flex;
          align-items: center;
          gap: 8px;
          margin-top: 20px;
          flex-wrap: wrap;
        }

        /* Inline Modal Style */
        .inline-modal-backdrop {
          position: fixed;
          inset: 0;
          background-color: rgba(0, 0, 0, 0.4);
          backdrop-filter: blur(4px);
          display: flex;
          align-items: center;
          justify-content: center;
          z-index: 1000;
          padding: 16px;
        }

        .inline-modal-card {
          width: 100%;
          max-width: 460px;
          background-color: var(--card);
          border: 1px solid var(--border);
          border-radius: var(--radius-lg);
          padding: 28px;
          box-shadow: var(--shadow-premium);
          box-sizing: border-box;
          animation: scaleIn 0.2s cubic-bezier(0.34, 1.56, 0.64, 1);
        }

        @keyframes scaleIn {
          from { transform: scale(0.95); opacity: 0; }
          to { transform: scale(1); opacity: 1; }
        }

        .inline-modal-title {
          font-size: 18px;
          font-weight: 700;
          color: var(--text-primary);
          margin: 0 0 12px 0;
        }

        .inline-modal-text {
          font-size: 14px;
          color: var(--text-secondary);
          line-height: 1.5;
          margin: 0 0 20px 0;
        }

        .inline-modal-actions {
          display: flex;
          justify-content: flex-end;
          gap: 12px;
        }
      `}</style>

      {/* Header Panel */}
      <div className="semesters-header">
        <div>
          <h2 style={{ fontSize: '22px', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>Academic Semesters</h2>
          <p className="semesters-subtitle">Organize and segment your attendance records by term.</p>
        </div>
        <button className="btn btn-primary" onClick={openAddModal}>
          <PlusCircle size={16} />
          <span>Add Semester</span>
        </button>
      </div>

      {/* Main Grid View */}
      {activeSemesters.length === 0 ? (
        <div 
          className="card flex-center" 
          style={{ 
            flexDirection: 'column', 
            gap: '20px', 
            padding: '60px 40px', 
            textAlign: 'center' 
          }}
        >
          <div style={{ padding: '16px', backgroundColor: 'var(--primary-light)', borderRadius: 'var(--radius-full)', color: 'var(--primary)' }}>
            <Layers size={36} />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <h3 style={{ fontSize: '18px', fontWeight: 700 }}>No Semesters Yet</h3>
            <p style={{ fontSize: '13px', color: 'var(--text-secondary)', maxWidth: '380px' }}>
              Add your first semester to get started organizing subjects and balancing classmates.
            </p>
          </div>
          <button className="btn btn-primary" onClick={openAddModal}>
            <span>Add Your First Semester</span>
          </button>
        </div>
      ) : (
        <div className="semesters-grid">
          {activeSemesters.map((sem) => {
            const isLocked = sem.isLocked === true;
            const isArchived = sem.isArchived === true;

            return (
              <div key={sem.id} className="card card-hover" style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
                {/* Semester Title & Badges */}
                <div className="semester-card-top">
                  <div>
                    <h3 className="semester-title">{sem.name}</h3>
                    <div className="semester-chips-row">
                      {isLocked && (
                        <span className="status-chip badge-warning">
                          <Lock size={10} />
                          <span>Locked</span>
                        </span>
                      )}
                      {isArchived && (
                        <span className="status-chip badge-neutral">
                          <Archive size={10} />
                          <span>Archived</span>
                        </span>
                      )}
                    </div>
                  </div>
                  <div style={{ padding: '8px', backgroundColor: 'var(--primary-light)', color: 'var(--primary)', borderRadius: '8px' }}>
                    <GraduationCap size={20} />
                  </div>
                </div>

                {/* 3-Column Stats Summary */}
                <div className="semester-stats-grid">
                  <div className="sem-stat-column">
                    <span className="sem-stat-val">{sem.subjectCount || 0}</span>
                    <span className="sem-stat-lbl">Subjects</span>
                  </div>
                  <div className="sem-stat-column">
                    <span className="sem-stat-val">{sem.transactionCount || 0}</span>
                    <span className="sem-stat-lbl">Logs</span>
                  </div>
                  <div className="sem-stat-column">
                    <span className="sem-stat-val" style={{ color: isLocked ? 'var(--warning)' : 'var(--success)' }}>
                      {isLocked ? 'Locked' : 'Active'}
                    </span>
                    <span className="sem-stat-lbl">Status</span>
                  </div>
                </div>

                {/* Action Controls Footer */}
                <div className="semester-actions-row">
                  <button 
                    className="btn btn-outline btn-sm"
                    onClick={() => navigate(`/semesters/${sem.id}`)}
                    style={{ flex: 1 }}
                  >
                    View Details
                  </button>

                  {/* Rename Pencil */}
                  <button
                    className="btn btn-outline btn-sm btn-icon"
                    onClick={() => openEditModal(sem)}
                    disabled={isArchived}
                    title="Rename Semester"
                  >
                    <Edit2 size={13} />
                  </button>

                  {/* Lock/Unlock Toggle */}
                  <button
                    className="btn btn-outline btn-sm btn-icon"
                    onClick={() => openLockModal(sem)}
                    disabled={isArchived}
                    title={isLocked ? 'Unlock Semester' : 'Lock Semester'}
                  >
                    {isLocked ? <Unlock size={13} /> : <Lock size={13} />}
                  </button>

                  {/* Archive Box */}
                  <button
                    className="btn btn-outline btn-sm btn-icon"
                    onClick={() => openArchiveModal(sem)}
                    disabled={isLocked || isArchived}
                    style={{ 
                      color: isLocked || isArchived ? 'inherit' : 'var(--text-secondary)',
                      borderColor: 'var(--border)'
                    }}
                    title="Archive Semester"
                  >
                    <Archive size={13} />
                  </button>

                  {/* Delete Trash */}
                  <button
                    className="btn btn-outline btn-sm btn-icon"
                    onClick={() => openDeleteModal(sem)}
                    disabled={isArchived}
                    style={{ 
                      color: isArchived ? 'inherit' : 'var(--danger)',
                      borderColor: isArchived ? 'var(--border)' : 'rgba(239, 68, 68, 0.2)'
                    }}
                    title="Delete Semester"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ========================================================================= */}
      {/* INLINE MODALS                                                             */}
      {/* ========================================================================= */}

      {/* 1. Add/Edit Semester Modal */}
      {(modalType === 'add' || modalType === 'edit') && (
        <div className="inline-modal-backdrop" onClick={closeModal}>
          <div className="inline-modal-card" onClick={e => e.stopPropagation()}>
            <h3 className="inline-modal-title">
              {modalType === 'add' ? 'Add Semester' : 'Edit Semester'}
            </h3>
            <form onSubmit={handleSaveSemester} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div className="form-group">
                <label className="form-label" htmlFor="sem-name-field">Semester Name</label>
                <input
                  id="sem-name-field"
                  type="text"
                  className="form-control"
                  placeholder="e.g. Semester 5 (Autumn 2026)"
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
      {modalType === 'lock' && selectedSemester && (
        <div className="inline-modal-backdrop" onClick={closeModal}>
          <div className="inline-modal-card" onClick={e => e.stopPropagation()}>
            <h3 className="inline-modal-title">
              {selectedSemester.isLocked ? 'Unlock Semester?' : 'Lock Semester?'}
            </h3>
            <p className="inline-modal-text">
              {selectedSemester.isLocked
                ? 'Unlock this semester? This will allow modifications to subjects and transactions again.'
                : 'Lock this semester? This prevents future modifications to subjects and transactions.'}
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
      {modalType === 'archive' && selectedSemester && (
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

      {/* 4. Delete Confirm Modal */}
      {modalType === 'delete' && selectedSemester && (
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
    </div>
  );
};

export default SemestersPage;
