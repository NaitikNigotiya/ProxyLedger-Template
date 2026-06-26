import React, { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { PlusCircle, Search, BookOpen, Edit2, Trash2, Lock } from 'lucide-react';
import { useSemesters } from '../hooks/useSemesters';
import { useSubjects } from '../hooks/useSubjects';
import { useTransactions } from '../hooks/useTransactions';
import { useSemesterSubjects } from '../hooks/useSemesterSubjects';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { Modal } from '../components/ui/Modal';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { EmptyState } from '../components/ui/EmptyState';
import { collection, query, where, getDocs, writeBatch } from 'firebase/firestore';
import { db } from '../firebase';
import { Subject } from '../types';
import {
  addSubject,
  updateSubject,
  deleteSubject,
  setSemesterSubjects
} from '../lib/firestore';

export const SubjectsPage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const uid = user?.uid || '';

  // Real-time hooks
  const { semesters } = useSemesters(uid);
  const { subjects } = useSubjects(uid);
  const { transactions } = useTransactions(uid);
  const { semesterSubjects } = useSemesterSubjects(uid);
  const { showToast } = useToast();

  // Search state
  const [searchQuery, setSearchQuery] = useState('');

  // Add/Edit modal state
  const [isAddEditOpen, setIsAddEditOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'add' | 'edit'>('add');
  const [selectedSubject, setSelectedSubject] = useState<Subject | null>(null);

  // Form fields
  const [subjectName, setSubjectName] = useState('');
  const [subjectCode, setSubjectCode] = useState('');
  const [checkedSemesterIds, setCheckedSemesterIds] = useState<string[]>([]);
  const [inlineError, setInlineError] = useState<string | null>(null);
  const [isActionPending, setIsActionPending] = useState(false);

  // Delete modal state
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);

  // Reset form fields helper
  const resetForm = () => {
    setSubjectName('');
    setSubjectCode('');
    setCheckedSemesterIds([]);
    setInlineError(null);
    setSelectedSubject(null);
  };

  // Close Add/Edit Modal
  const handleCloseModal = () => {
    setIsAddEditOpen(false);
    resetForm();
  };

  // Open Add Modal
  const openAddModal = () => {
    resetForm();
    setModalMode('add');
    setIsAddEditOpen(true);
  };

  // Open Edit Modal
  const openEditModal = (sub: Subject) => {
    setSelectedSubject(sub);
    setModalMode('edit');
    setSubjectName(sub.name);
    setSubjectCode(sub.code || '');
    
    // Pre-check semesters already assigned (edit mode)
    const currentAssignedIds = semesterSubjects
      .filter(ss => ss.subjectId === sub.id)
      .map(ss => ss.semesterId);
    setCheckedSemesterIds(currentAssignedIds);
    setInlineError(null);
    setIsAddEditOpen(true);
  };

  // Handle Add/Edit Submit
  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setInlineError(null);
    const trimmedName = subjectName.trim();
    const trimmedCode = subjectCode.trim();

    if (!trimmedName) {
      setInlineError('Subject name is required.');
      return;
    }

    // Unique name check
    const isDuplicate = subjects.some(s => {
      const isSameName = s.name.toLowerCase().trim() === trimmedName.toLowerCase().trim();
      if (modalMode === 'add') {
        return isSameName;
      } else {
        return isSameName && s.id !== selectedSubject?.id;
      }
    });

    if (isDuplicate) {
      setInlineError('A subject with this name already exists.');
      return;
    }

    setIsActionPending(true);
    try {
      if (modalMode === 'add') {
        // 1. Call addSubject(uid, { name, code })
        const newSubjectId = await addSubject(uid, { name: trimmedName, code: trimmedCode });

        // 2. Call setSemesterSubjects(uid, newSubjectId, checkedSemesterIds)
        await setSemesterSubjects(uid, newSubjectId, checkedSemesterIds);

        // 3. Show toast "Subject added"
        showToast('Subject added');
      } else if (modalMode === 'edit' && selectedSubject) {
        const subjectId = selectedSubject.id;

        // 1. Call updateSubject(uid, subjectId, { name, code })
        await updateSubject(uid, subjectId, { name: trimmedName, code: trimmedCode });

        // 2. Call setSemesterSubjects(uid, subjectId, checkedSemesterIds)
        await setSemesterSubjects(uid, subjectId, checkedSemesterIds);

        // 3. If name changed, update subjectName in all transactions where subjectId matches (batch update)
        const nameChanged = selectedSubject.name !== trimmedName;
        if (nameChanged) {
          const txsRef = collection(db, 'users', uid, 'transactions');
          const txsQuery = query(txsRef, where('subjectId', '==', subjectId));
          const txsSnapshot = await getDocs(txsQuery);

          if (!txsSnapshot.empty) {
            const batch = writeBatch(db);
            txsSnapshot.docs.forEach(docSnap => {
              batch.update(docSnap.ref, { subjectName: trimmedName });
            });
            await batch.commit();
          }
        }

        // 4. Show toast "Subject updated"
        showToast('Subject updated');
      }
      setIsAddEditOpen(false);
      resetForm();
    } catch (err) {
      console.error(err);
      setInlineError('An error occurred while saving the subject.');
    } finally {
      setIsActionPending(false);
    }
  };

  // Handle Delete Confirm
  const handleDeleteConfirm = async () => {
    if (!selectedSubject) return;
    setIsActionPending(true);
    const subjectId = selectedSubject.id;
    try {
      // 1. deleteSubject(uid, subjectId)
      await deleteSubject(uid, subjectId);

      // 2. Delete all semesterSubject docs where subjectId matches
      const semSubsRef = collection(db, 'users', uid, 'semesterSubjects');
      const semSubsQuery = query(semSubsRef, where('subjectId', '==', subjectId));
      const semSubsSnapshot = await getDocs(semSubsQuery);

      // 3. Delete all transactions where subjectId matches
      const txsRef = collection(db, 'users', uid, 'transactions');
      const txsQuery = query(txsRef, where('subjectId', '==', subjectId));
      const txsSnapshot = await getDocs(txsQuery);

      const batch = writeBatch(db);
      semSubsSnapshot.docs.forEach(docSnap => batch.delete(docSnap.ref));
      txsSnapshot.docs.forEach(docSnap => batch.delete(docSnap.ref));
      await batch.commit();

      // 4. Show toast "Subject deleted"
      showToast('Subject deleted');

      setIsDeleteOpen(false);
      setSelectedSubject(null);
    } catch (err) {
      console.error(err);
      showToast('Failed to delete subject.');
    } finally {
      setIsActionPending(false);
    }
  };

  // Filter subjects by search query in real time
  const filteredSubjects = useMemo(() => {
    const queryText = searchQuery.trim().toLowerCase();
    if (!queryText) return subjects;
    return subjects.filter(s => 
      s.name.toLowerCase().includes(queryText) ||
      (s.code && s.code.toLowerCase().includes(queryText))
    );
  }, [subjects, searchQuery]);

  const hasSubjects = subjects.length > 0;

  // Render the modal footer buttons dynamically
  const modalFooter = (
    <>
      <button type="button" className="btn btn-outline" onClick={handleCloseModal} disabled={isActionPending}>
        Cancel
      </button>
      <button type="submit" form="subject-form" className="btn btn-primary" disabled={isActionPending}>
        {isActionPending ? 'Saving...' : modalMode === 'add' ? 'Add Subject' : 'Save Changes'}
      </button>
    </>
  );

  return (
    <div style={{ boxSizing: 'border-box' }}>
      {/* Dynamic styles to override and guarantee responsive 3-column grid and transitions */}
      <style>{`
        .subjects-page-grid {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 20px;
        }
        @media (max-width: 1024px) {
          .subjects-page-grid {
            grid-template-columns: repeat(2, 1fr);
          }
        }
        @media (max-width: 640px) {
          .subjects-page-grid {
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
          <h1 className="page-title" style={{ margin: 0, fontSize: '24px', fontWeight: 800, color: 'var(--text-primary)' }}>Subjects</h1>
          <p className="page-subtitle" style={{ margin: '4px 0 0 0', fontSize: '14px', color: 'var(--text-secondary)' }}>
            Manage academic subjects and view detailed proxy stats.
          </p>
        </div>
        <button className="btn btn-primary" onClick={openAddModal}>
          <PlusCircle size={16} />
          <span>Add Subject</span>
        </button>
      </div>

      {/* Search Bar - Full Width Input */}
      {hasSubjects && (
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
            placeholder="Search subjects by name or code..." 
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

      {/* Empty State / Grid */}
      {!hasSubjects ? (
        <EmptyState
          title="No Subjects Yet"
          description="Add your first subject to start tracking proxies"
          icon={<BookOpen size={40} style={{ color: 'var(--primary)' }} />}
          actionButton={
            <button className="btn btn-primary" onClick={openAddModal}>
              <PlusCircle size={16} />
              <span>Add Subject</span>
            </button>
          }
        />
      ) : filteredSubjects.length === 0 ? (
        <EmptyState
          title="No Match Found"
          description={`We couldn't find any subject matching "${searchQuery}"`}
          icon={<Search size={40} style={{ color: 'var(--text-light)' }} />}
          actionButton={
            <button className="btn btn-outline" onClick={() => setSearchQuery('')}>
              Clear Search
            </button>
          }
        />
      ) : (
        <div className="subjects-page-grid">
          {filteredSubjects.map(sub => {
            // Derive proxy counts from transactions in hook data
            const subTxs = transactions.filter(t => t.subjectId === sub.id);
            const totalProxies = subTxs.length;
            const givenCount = subTxs.filter(t => t.type === 'Given').length;
            const receivedCount = subTxs.filter(t => t.type === 'Received').length;

            // Resolve assigned semesters
            const assignedSemesterIds = semesterSubjects
              .filter(ss => ss.subjectId === sub.id)
              .map(ss => ss.semesterId);
            const assignedSemesters = semesters.filter(sem => assignedSemesterIds.includes(sem.id));

            return (
              <div 
                key={sub.id} 
                className="card card-hover" 
                style={{ display: 'flex', flexDirection: 'column', gap: '16px', height: '100%', cursor: 'pointer' }}
                onClick={() => navigate(`/subjects/${sub.id}`)}
              >
                {/* Top Row: subject name + code badge */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px' }}>
                  <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
                    <div style={{ padding: '8px', backgroundColor: 'var(--primary-light)', color: 'var(--primary)', borderRadius: 'var(--radius-md)', display: 'inline-flex' }}>
                      <BookOpen size={18} />
                    </div>
                    <div>
                      <h3 
                        style={{ fontSize: '16px', fontWeight: 700, color: 'var(--text-primary)', margin: 0, lineHeight: 1.3 }}
                        onClick={(e) => { e.stopPropagation(); navigate(`/subjects/${sub.id}`); }}
                      >
                        {sub.name}
                      </h3>
                    </div>
                  </div>
                  {sub.code && (
                    <span className="badge badge-neutral" style={{ flexShrink: 0, fontSize: '11px' }}>
                      {sub.code}
                    </span>
                  )}
                </div>

                {/* Stats Row */}
                <div style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(3, 1fr)',
                  textAlign: 'center',
                  padding: '12px 8px',
                  backgroundColor: 'var(--background)',
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid var(--border)',
                  gap: '8px'
                }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-light)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Total</span>
                    <span style={{ fontSize: '15px', fontWeight: 700, color: 'var(--text-primary)' }}>{totalProxies}</span>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', borderLeft: '1px solid var(--border)', borderRight: '1px solid var(--border)' }}>
                    <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-light)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Given</span>
                    <span style={{ fontSize: '15px', fontWeight: 700, color: 'var(--success)' }}>{givenCount}</span>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-light)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Received</span>
                    <span style={{ fontSize: '15px', fontWeight: 700, color: 'var(--info)' }}>{receivedCount}</span>
                  </div>
                </div>

                {/* Semester Tags Row */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-secondary)' }}>Semesters</span>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                    {assignedSemesters.length === 0 ? (
                       <span className="text-light" style={{ fontSize: '12px', fontStyle: 'italic' }}>No semesters</span>
                    ) : (
                      assignedSemesters.map(sem => (
                        <span key={sem.id} className="badge badge-neutral" style={{ fontSize: '11px', padding: '4px 8px' }}>
                          {sem.name}
                        </span>
                      ))
                    )}
                  </div>
                </div>

                {/* Actions Row */}
                <div style={{ display: 'flex', gap: '8px', marginTop: 'auto', paddingTop: '16px', justifyContent: 'flex-end', alignItems: 'center' }}>
                  <button 
                    className="btn btn-ghost btn-sm"
                    style={{ marginRight: 'auto', fontWeight: 600, fontSize: '12px', padding: '6px 12px', height: '32px' }}
                    onClick={(e) => { e.stopPropagation(); navigate(`/subjects/${sub.id}`); }}
                  >
                    View Details
                  </button>
                  <button 
                    className="btn-icon" 
                    onClick={(e) => { e.stopPropagation(); openEditModal(sub); }}
                    title="Edit Subject"
                    style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: '32px', height: '32px' }}
                  >
                    <Edit2 size={14} />
                  </button>
                  <button 
                    className="btn-icon btn-icon-danger" 
                    onClick={(e) => { e.stopPropagation(); setSelectedSubject(sub); setIsDeleteOpen(true); }}
                    title="Delete Subject"
                    style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: '32px', height: '32px' }}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add/Edit Subject Modal */}
      <Modal
        isOpen={isAddEditOpen}
        onClose={handleCloseModal}
        title={modalMode === 'add' ? 'Add Subject' : 'Edit Subject'}
        footer={modalFooter}
      >
        <form id="subject-form" onSubmit={handleFormSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {/* Subject Name */}
          <div className="form-group">
            <label className="form-label" htmlFor="subj-name-field">Subject Name *</label>
            <input
              id="subj-name-field"
              type="text"
              className="form-control"
              placeholder="e.g. Database Management Systems"
              value={subjectName}
              onChange={e => setSubjectName(e.target.value)}
              required
              autoFocus
              disabled={isActionPending}
            />
          </div>

          {/* Subject Code */}
          <div className="form-group">
            <label className="form-label" htmlFor="subj-code-field">Subject Code</label>
            <input
              id="subj-code-field"
              type="text"
              className="form-control"
              placeholder="e.g. CS301"
              value={subjectCode}
              onChange={e => setSubjectCode(e.target.value)}
              disabled={isActionPending}
            />
          </div>

          {/* Semester Assignment list */}
          <div className="form-group">
            <label className="form-label" style={{ marginBottom: '8px' }}>Semester Assignment</label>
            {semesters.length === 0 ? (
              <div style={{ padding: '12px', textAlign: 'center', color: 'var(--text-light)', fontSize: '13px', border: '1px dashed var(--border)', borderRadius: 'var(--radius-md)' }}>
                No semesters found. Create a semester first to assign subjects.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '200px', overflowY: 'auto', paddingRight: '4px' }}>
                {semesters.map(sem => {
                  const isLockedOrArchived = sem.isLocked || sem.isArchived;
                  const isChecked = checkedSemesterIds.includes(sem.id);

                  return (
                    <label 
                      key={sem.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '10px',
                        padding: '10px 12px',
                        border: '1px solid var(--border)',
                        borderRadius: 'var(--radius-md)',
                        backgroundColor: 'var(--background)',
                        cursor: isLockedOrArchived ? 'not-allowed' : 'pointer',
                        opacity: isLockedOrArchived ? 0.6 : 1,
                        userSelect: 'none'
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        disabled={isLockedOrArchived || isActionPending}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setCheckedSemesterIds(prev => [...prev, sem.id]);
                          } else {
                            setCheckedSemesterIds(prev => prev.filter(id => id !== sem.id));
                          }
                        }}
                        style={{
                          width: '16px',
                          height: '16px',
                          accentColor: 'var(--primary)',
                          cursor: isLockedOrArchived ? 'not-allowed' : 'pointer'
                        }}
                      />
                      <span style={{ fontSize: '14px', fontWeight: 500, color: 'var(--text-primary)', flexGrow: 1 }}>
                        {sem.name}
                      </span>
                      {isLockedOrArchived && (
                        <span style={{ display: 'flex', alignItems: 'center', color: 'var(--text-light)' }} title="Locked or Archived">
                          <Lock size={14} />
                        </span>
                      )}
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          {/* Inline Errors */}
          {inlineError && <span className="form-error">{inlineError}</span>}
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <ConfirmModal
        isOpen={isDeleteOpen}
        onClose={() => { setIsDeleteOpen(false); setSelectedSubject(null); }}
        onConfirm={handleDeleteConfirm}
        title="Delete Subject?"
        message="This will permanently delete the subject, remove it from all semesters, and delete all associated transactions."
        confirmText={isActionPending ? 'Deleting...' : 'Delete'}
        isDanger={true}
      />
    </div>
  );
};

export default SubjectsPage;
