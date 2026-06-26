import React, { useMemo, useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  Search, 
  Trash2, 
  Edit2, 
  Filter, 
  ChevronLeft, 
  ChevronRight,
  FileX,
  Lock
} from 'lucide-react';
import { useFriends } from '../hooks/useFriends';
import { useSubjects } from '../hooks/useSubjects';
import { useSemesters } from '../hooks/useSemesters';
import { useTransactions } from '../hooks/useTransactions';
import { useSemesterSubjects } from '../hooks/useSemesterSubjects';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { Modal } from '../components/ui/Modal';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { EmptyState } from '../components/ui/EmptyState';
import { Badge } from '../components/ui/Badge';
import { Transaction } from '../types';
import { formatDisplayDate, getInitials } from '../lib/utils';
import { updateTransaction, deleteTransaction } from '../lib/firestore';

export const HistoryPage: React.FC = () => {
  const { user } = useAuth();
  const uid = user?.uid || '';
  const navigate = useNavigate();

  // Real-time hooks
  const { friends } = useFriends(uid);
  const { subjects } = useSubjects(uid);
  const { semesters } = useSemesters(uid);
  const { allTransactions } = useTransactions(uid);
  const { semesterSubjects } = useSemesterSubjects(uid);
  const { showToast } = useToast();

  // --- FILTER STATES ---
  const [search, setSearch] = useState('');
  const [friendId, setFriendId] = useState('all');
  const [subjectId, setSubjectId] = useState('all');
  const [type, setType] = useState<'All' | 'Given' | 'Received'>('All');
  const [semesterId, setSemesterId] = useState('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // Sorting state (toggle, default Date ↓ / desc)
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 25;

  // Modals state
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [selectedTx, setSelectedTx] = useState<Transaction | null>(null);

  // Edit form states
  const [editFriendId, setEditFriendId] = useState('');
  const [editSubjectId, setEditSubjectId] = useState('');
  const [editSemesterId, setEditSemesterId] = useState('');
  const [editType, setEditType] = useState<'Given' | 'Received'>('Given');
  const [editDate, setEditDate] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const [isActionPending, setIsActionPending] = useState(false);

  // Reset page when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [search, friendId, subjectId, type, semesterId, startDate, endDate]);

  // --- FILTER & SORT PIPELINE ---
  const filteredTransactions = useMemo(() => {
    return allTransactions
      .filter(t => {
        // Search: match against friendName, subjectName, notes (case insensitive)
        const queryText = search.trim().toLowerCase();
        const matchesSearch = 
          !queryText ||
          t.friendName.toLowerCase().includes(queryText) ||
          t.subjectName.toLowerCase().includes(queryText) ||
          t.notes.toLowerCase().includes(queryText);

        // Friend: exact friendId match
        const matchesFriend = friendId === 'all' || t.friendId === friendId;

        // Subject: exact subjectId match
        const matchesSubject = subjectId === 'all' || t.subjectId === subjectId;

        // Type: exact type match
        const matchesType = type === 'All' || t.type === type;

        // Semester: exact semesterId match
        const matchesSemester = semesterId === 'all' || t.semesterId === semesterId;

        // Date range: transaction date >= from AND <= to
        let matchesDates = true;
        if (startDate) matchesDates = matchesDates && t.date >= startDate;
        if (endDate) matchesDates = matchesDates && t.date <= endDate;

        return matchesSearch && matchesFriend && matchesSubject && matchesType && matchesSemester && matchesDates;
      })
      .sort((a, b) => {
        const timeA = new Date(a.date).getTime();
        const timeB = new Date(b.date).getTime();
        return sortOrder === 'desc' ? timeB - timeA : timeA - timeB;
      });
  }, [allTransactions, search, friendId, subjectId, type, semesterId, startDate, endDate, sortOrder]);

  // --- PAGINATION FEED ---
  const paginatedTransactions = useMemo(() => {
    const startIndex = (currentPage - 1) * itemsPerPage;
    return filteredTransactions.slice(startIndex, startIndex + itemsPerPage);
  }, [filteredTransactions, currentPage]);

  const totalPages = Math.max(1, Math.ceil(filteredTransactions.length / itemsPerPage));

  // Clear all filters handler
  const handleClearFilters = () => {
    setSearch('');
    setFriendId('all');
    setSubjectId('all');
    setType('All');
    setSemesterId('all');
    setStartDate('');
    setEndDate('');
  };

  // Truncate notes helper
  const truncateNotes = (notes: string) => {
    if (!notes) return '';
    return notes.length > 40 ? `${notes.substring(0, 40)}...` : notes;
  };

  // Trigger edit modal pre-fill
  const triggerEdit = (tx: Transaction) => {
    setSelectedTx(tx);
    setEditFriendId(tx.friendId);
    setEditSubjectId(tx.subjectId);
    setEditSemesterId(tx.semesterId);
    setEditType(tx.type);
    setEditDate(tx.date);
    setEditNotes(tx.notes);
    setEditError(null);
    setIsEditOpen(true);
  };

  // Edit submit handler
  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setEditError(null);
    if (!selectedTx) return;

    if (!editDate) {
      setEditError('Date is required.');
      return;
    }
    if (!editFriendId) {
      setEditError('Friend is required.');
      return;
    }
    if (!editSubjectId) {
      setEditError('Subject is required.');
      return;
    }
    if (!editSemesterId) {
      setEditError('Semester is required.');
      return;
    }

    setIsActionPending(true);
    try {
      const selectedFriend = friends.find(f => f.id === editFriendId);
      const selectedSubject = subjects.find(s => s.id === editSubjectId);
      const selectedSemester = semesters.find(s => s.id === editSemesterId);

      const updatedFields = {
        date: editDate,
        type: editType,
        friendId: editFriendId,
        friendName: selectedFriend?.name || selectedTx.friendName,
        subjectId: editSubjectId,
        subjectName: selectedSubject?.name || selectedTx.subjectName,
        semesterId: editSemesterId,
        semesterName: selectedSemester?.name || selectedTx.semesterName || '',
        notes: editNotes.trim()
      };

      // Call updateTransaction(uid, txId, updatedFields)
      await updateTransaction(uid, selectedTx.id, updatedFields);
      
      showToast('Transaction updated');
      setIsEditOpen(false);
      setSelectedTx(null);
    } catch (err) {
      console.error(err);
      setEditError('Failed to update transaction.');
    } finally {
      setIsActionPending(false);
    }
  };

  // Trigger delete modal
  const triggerDelete = (tx: Transaction) => {
    setSelectedTx(tx);
    setIsDeleteOpen(true);
  };

  // Delete confirm handler
  const handleDeleteConfirm = async () => {
    if (!selectedTx) return;
    setIsActionPending(true);
    try {
      // Call deleteTransaction(uid, txId)
      await deleteTransaction(uid, selectedTx.id);
      showToast('Transaction deleted');
      setIsDeleteOpen(false);
      setSelectedTx(null);
    } catch (err) {
      console.error(err);
      showToast('Failed to delete transaction.');
    } finally {
      setIsActionPending(false);
    }
  };

  // Filter subjects for editing to the selected semester
  const editSemesterSubjects = useMemo(() => {
    if (!editSemesterId) return [];
    const assignedSubjectIds = semesterSubjects
      .filter(ss => ss.semesterId === editSemesterId)
      .map(ss => ss.subjectId);
    return subjects.filter(s => assignedSubjectIds.includes(s.id));
  }, [subjects, semesterSubjects, editSemesterId]);

  // Clear subject in edit modal when semester changes
  useEffect(() => {
    if (isEditOpen) {
      setEditSubjectId('');
    }
  }, [editSemesterId]);

  const hasFiltersActive = search || friendId !== 'all' || subjectId !== 'all' || type !== 'All' || semesterId !== 'all' || startDate || endDate;

  return (
    <div style={{ boxSizing: 'border-box' }}>
      {/* Local responsive style overrides */}
      <style>{`
        .filters-row-1 {
          display: grid;
          grid-template-columns: repeat(4, 1fr);
          gap: 16px;
        }
        .filters-row-2 {
          display: grid;
          grid-template-columns: repeat(4, 1fr);
          gap: 16px;
          align-items: flex-end;
        }
        @media (max-width: 1024px) {
          .filters-row-1, .filters-row-2 {
            grid-template-columns: repeat(2, 1fr) !important;
          }
        }
        @media (max-width: 600px) {
          .filters-row-1, .filters-row-2 {
            grid-template-columns: 1fr !important;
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

      {/* Header */}
      <div className="page-header" style={{ marginBottom: '24px' }}>
        <div>
          <h1 className="page-title" style={{ margin: 0, fontSize: '24px', fontWeight: 800, color: 'var(--text-primary)' }}>History</h1>
          <p className="page-subtitle" style={{ margin: '4px 0 0 0', fontSize: '14px', color: 'var(--text-secondary)' }}>
            Chronological audit log of all classmate proxy transactions.
          </p>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="card" style={{ padding: '20px', marginBottom: '24px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
        {/* Row 1 — 4 columns */}
        <div className="filters-row-1">
          {/* Search input */}
          <div className="form-group" style={{ margin: 0 }}>
            <label className="form-label">Search</label>
            <div style={{ position: 'relative' }}>
              <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-light)' }} />
              <input
                type="text"
                className="form-control"
                placeholder="Search friend, subject, notes..."
                value={search}
                onChange={e => setSearch(e.target.value)}
                style={{ paddingLeft: '36px', boxSizing: 'border-box' }}
              />
            </div>
          </div>

          {/* Friend filter */}
          <div className="form-group" style={{ margin: 0 }}>
            <label className="form-label">Friend</label>
            <select className="form-control" value={friendId} onChange={e => setFriendId(e.target.value)}>
              <option value="all">All Friends</option>
              {friends.map(f => (
                <option key={f.id} value={f.id}>{f.name}</option>
              ))}
            </select>
          </div>

          {/* Subject filter */}
          <div className="form-group" style={{ margin: 0 }}>
            <label className="form-label">Subject</label>
            <select className="form-control" value={subjectId} onChange={e => setSubjectId(e.target.value)}>
              <option value="all">All Subjects</option>
              {subjects.map(s => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>

          {/* Type filter */}
          <div className="form-group" style={{ margin: 0 }}>
            <label className="form-label">Type</label>
            <select className="form-control" value={type} onChange={e => setType(e.target.value as any)}>
              <option value="All">All Types</option>
              <option value="Given">Given</option>
              <option value="Received">Received</option>
            </select>
          </div>
        </div>

        {/* Row 2 — 3 columns + clear button */}
        <div className="filters-row-2">
          {/* Semester filter */}
          <div className="form-group" style={{ margin: 0 }}>
            <label className="form-label">Semester</label>
            <select className="form-control" value={semesterId} onChange={e => setSemesterId(e.target.value)}>
              <option value="all">All Semesters</option>
              {semesters.map(sem => (
                <option key={sem.id} value={sem.id}>{sem.name}</option>
              ))}
            </select>
          </div>

          {/* Date From */}
          <div className="form-group" style={{ margin: 0 }}>
            <label className="form-label">From</label>
            <input
              type="date"
              className="form-control"
              value={startDate}
              onChange={e => setStartDate(e.target.value)}
            />
          </div>

          {/* Date To */}
          <div className="form-group" style={{ margin: 0 }}>
            <label className="form-label">To</label>
            <input
              type="date"
              className="form-control"
              value={endDate}
              onChange={e => setEndDate(e.target.value)}
            />
          </div>

          {/* Clear Filters Button */}
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={handleClearFilters}
            style={{ height: '40px', width: '100%' }}
          >
            Clear Filters
          </button>
        </div>
      </div>

      {/* Results Summary Row */}
      {allTransactions.length > 0 && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
          <span style={{ fontSize: '13px', color: 'var(--text-secondary)', fontWeight: 600 }}>
            Showing {filteredTransactions.length} of {allTransactions.length} transactions
          </span>
          
          {/* Sort Button Group */}
          <div style={{ display: 'flex', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', padding: '2px', backgroundColor: 'var(--background)' }}>
            <button
              type="button"
              onClick={() => setSortOrder('desc')}
              style={{
                padding: '6px 12px',
                fontSize: '12px',
                fontWeight: 700,
                backgroundColor: sortOrder === 'desc' ? 'var(--card)' : 'transparent',
                color: sortOrder === 'desc' ? 'var(--primary)' : 'var(--text-secondary)',
                border: 'none',
                borderRadius: 'var(--radius-sm)',
                cursor: 'pointer',
                transition: 'var(--transition-fast)'
              }}
            >
              Date ↓
            </button>
            <button
              type="button"
              onClick={() => setSortOrder('asc')}
              style={{
                padding: '6px 12px',
                fontSize: '12px',
                fontWeight: 700,
                backgroundColor: sortOrder === 'asc' ? 'var(--card)' : 'transparent',
                color: sortOrder === 'asc' ? 'var(--primary)' : 'var(--text-secondary)',
                border: 'none',
                borderRadius: 'var(--radius-sm)',
                cursor: 'pointer',
                transition: 'var(--transition-fast)'
              }}
            >
              Date ↑
            </button>
          </div>
        </div>
      )}

      {/* Empty State / Grid of logs */}
      {allTransactions.length === 0 ? (
        <EmptyState
          title="No Transactions Yet"
          description="Start logging proxies using Add Proxy"
          icon={<FileX size={40} style={{ color: 'var(--text-light)' }} />}
          actionButton={
            <button className="btn btn-primary" onClick={() => navigate('/add-proxy')}>
              Add Proxy
            </button>
          }
        />
      ) : filteredTransactions.length === 0 ? (
        <EmptyState
          title="No Matching Transactions"
          description="Try adjusting your filters"
          icon={<Filter size={40} style={{ color: 'var(--text-light)' }} />}
          actionButton={
            <button className="btn btn-outline" onClick={handleClearFilters}>
              Reset Filters
            </button>
          }
        />
      ) : (
        <div className="card table-card" style={{ padding: 0, overflow: 'hidden' }}>
          <div className="table-container">
            <table className="custom-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Friend</th>
                  <th>Subject</th>
                  <th>Semester</th>
                  <th>Type</th>
                  <th>Notes</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {paginatedTransactions.map(t => {
                  const sem = semesters.find(s => s.id === t.semesterId);
                  const isSemLocked = !!sem?.isLocked;

                  return (
                    <tr key={t.id}>
                      {/* Date */}
                      <td style={{ fontSize: '13px', whiteSpace: 'nowrap' }}>
                        {formatDisplayDate(t.date)}
                      </td>

                      {/* Friend */}
                      <td style={{ verticalAlign: 'middle' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <div style={{
                            width: '32px',
                            height: '32px',
                            borderRadius: '50%',
                            backgroundColor: friends.find(f => f.id === t.friendId)?.avatarColor || friends.find(f => f.id === t.friendId)?.colorAvatar || '#6C5CE7',
                            color: '#FFFFFF',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: '12px',
                            fontWeight: 700,
                            flexShrink: 0
                          }}>
                            {getInitials(t.friendName)}
                          </div>
                          <span style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-primary)' }}>
                            {t.friendName}
                          </span>
                        </div>
                      </td>

                      {/* Subject */}
                      <td style={{ fontSize: '14px', fontWeight: 600 }}>
                        {t.subjectName}
                      </td>

                      {/* Semester */}
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <span style={{ fontSize: '13px', color: 'var(--text-secondary)', fontWeight: 500 }}>
                            {t.semesterName || sem?.name || 'Semester'}
                          </span>
                          {isSemLocked && (
                            <Badge variant="warning" style={{ fontSize: '8px', padding: '1px 4px' }} title="Term is locked">
                              <Lock size={8} />
                            </Badge>
                          )}
                        </div>
                      </td>

                      {/* Type */}
                      <td>
                        <span className={`badge ${t.type === 'Given' ? 'badge-primary' : 'badge-info'}`}>
                          {t.type}
                        </span>
                      </td>

                      {/* Notes */}
                      <td style={{ fontSize: '13px', color: 'var(--text-secondary)', maxWidth: '240px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={t.notes || 'No comments'}>
                        {truncateNotes(t.notes) || <span style={{ color: 'var(--text-light)', fontStyle: 'italic' }}>—</span>}
                      </td>

                      {/* Actions */}
                      <td style={{ textAlign: 'right' }}>
                        <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', alignItems: 'center' }}>
                          <button
                            type="button"
                            className="btn-icon"
                            onClick={() => triggerEdit(t)}
                            title="Edit Record"
                            style={{ width: '32px', height: '32px' }}
                          >
                            <Edit2 size={13} />
                          </button>
                          <button
                            type="button"
                            className="btn-icon btn-icon-danger"
                            onClick={() => triggerDelete(t)}
                            title="Delete Record"
                            style={{ width: '32px', height: '32px' }}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div style={{ 
              display: 'flex', 
              alignItems: 'center', 
              justifyContent: 'space-between', 
              padding: '16px 24px', 
              borderTop: '1px solid var(--border)',
              fontSize: '13px',
              color: 'var(--text-secondary)',
              fontWeight: 600
            }}>
              <span>
                Page {currentPage} of {totalPages}
              </span>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  className="btn btn-outline btn-sm"
                  onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                  disabled={currentPage === 1}
                >
                  Previous
                </button>
                <button
                  className="btn btn-outline btn-sm"
                  onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                  disabled={currentPage === totalPages}
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Edit Transaction Modal */}
      <Modal
        isOpen={isEditOpen}
        onClose={() => { setIsEditOpen(false); setSelectedTx(null); }}
        title="Edit Transaction"
        footer={
          <>
            <button className="btn btn-outline" onClick={() => { setIsEditOpen(false); setSelectedTx(null); }} disabled={isActionPending}>
              Cancel
            </button>
            <button className="btn btn-primary" type="submit" form="edit-transaction-form" disabled={isActionPending}>
              {isActionPending ? 'Saving...' : 'Save Changes'}
            </button>
          </>
        }
      >
        <form id="edit-transaction-form" onSubmit={handleEditSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {/* 1. Date */}
          <div className="form-group">
            <label className="form-label" htmlFor="edit-tx-date">Date of Class *</label>
            <input
              id="edit-tx-date"
              type="date"
              className="form-control"
              value={editDate}
              onChange={e => setEditDate(e.target.value)}
              disabled={isActionPending}
              required
            />
          </div>

          {/* 2. Type toggle pill group */}
          <div className="form-group">
            <label className="form-label">Proxy Type *</label>
            <div style={{ display: 'flex', gap: '12px' }}>
              <button
                type="button"
                onClick={() => setEditType('Given')}
                disabled={isActionPending}
                style={{
                  flex: 1,
                  padding: '10px',
                  borderRadius: 'var(--radius-md)',
                  fontWeight: 700,
                  cursor: 'pointer',
                  textAlign: 'center',
                  border: editType === 'Given' ? '1px solid var(--primary)' : '1px solid var(--border)',
                  backgroundColor: editType === 'Given' ? 'var(--primary)' : 'var(--background)',
                  color: editType === 'Given' ? '#FFFFFF' : 'var(--text-secondary)',
                  boxShadow: editType === 'Given' ? 'var(--shadow-md)' : 'none',
                  transition: 'var(--transition-fast)'
                }}
              >
                Given
              </button>
              <button
                type="button"
                onClick={() => setEditType('Received')}
                disabled={isActionPending}
                style={{
                  flex: 1,
                  padding: '10px',
                  borderRadius: 'var(--radius-md)',
                  fontWeight: 700,
                  cursor: 'pointer',
                  textAlign: 'center',
                  border: editType === 'Received' ? '1px solid var(--primary)' : '1px solid var(--border)',
                  backgroundColor: editType === 'Received' ? 'var(--primary)' : 'var(--background)',
                  color: editType === 'Received' ? '#FFFFFF' : 'var(--text-secondary)',
                  boxShadow: editType === 'Received' ? 'var(--shadow-md)' : 'none',
                  transition: 'var(--transition-fast)'
                }}
              >
                Received
              </button>
            </div>
          </div>

          {/* 3. Friend select */}
          <div className="form-group">
            <label className="form-label" htmlFor="edit-tx-friend">Friend / Classmate *</label>
            <select
              id="edit-tx-friend"
              className="form-control"
              value={editFriendId}
              onChange={e => setEditFriendId(e.target.value)}
              disabled={isActionPending}
              required
            >
              {friends.map(f => (
                <option key={f.id} value={f.id}>{f.name}</option>
              ))}
            </select>
          </div>

          {/* 4. Semester select */}
          <div className="form-group">
            <label className="form-label" htmlFor="edit-tx-semester">Semester Term *</label>
            <select
              id="edit-tx-semester"
              className="form-control"
              value={editSemesterId}
              onChange={e => setEditSemesterId(e.target.value)}
              disabled={isActionPending}
              required
            >
              {semesters.map(sem => (
                <option key={sem.id} value={sem.id}>{sem.name}</option>
              ))}
            </select>
          </div>

          {/* 5. Subject select (filtered to the selected semester) */}
          <div className="form-group">
            <label className="form-label" htmlFor="edit-tx-subject">Subject Course *</label>
            <select
              id="edit-tx-subject"
              className="form-control"
              value={editSubjectId}
              onChange={e => setEditSubjectId(e.target.value)}
              disabled={!editSemesterId || isActionPending}
              required
            >
              <option value="" disabled>Select a subject...</option>
              {editSemesterSubjects.map(sub => (
                <option key={sub.id} value={sub.id}>
                  {sub.name} {sub.code ? `(${sub.code})` : ''}
                </option>
              ))}
            </select>
          </div>

          {/* 6. Notes */}
          <div className="form-group">
            <label className="form-label" htmlFor="edit-tx-notes">Notes (Optional)</label>
            <textarea
              id="edit-tx-notes"
              className="form-control"
              placeholder="Optional notes..."
              rows={3}
              value={editNotes}
              onChange={e => setEditNotes(e.target.value.substring(0, 200))}
              disabled={isActionPending}
            />
            <span style={{ fontSize: '11px', color: 'var(--text-light)', textAlign: 'right', display: 'block', marginTop: '4px' }}>
              {editNotes.length}/200
            </span>
          </div>

          {/* Errors */}
          {editError && <span className="form-error">{editError}</span>}
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <ConfirmModal
        isOpen={isDeleteOpen}
        onClose={() => { setIsDeleteOpen(false); setSelectedTx(null); }}
        onConfirm={handleDeleteConfirm}
        title="Delete Transaction?"
        message="Delete this proxy record? This cannot be undone."
        confirmText={isActionPending ? 'Deleting...' : 'Delete'}
        isDanger={true}
      />
    </div>
  );
};

export default HistoryPage;
