import React, { useState, useEffect, useMemo } from 'react';
import { Layers, Info } from 'lucide-react';
import { useFriends } from '../hooks/useFriends';
import { useSubjects } from '../hooks/useSubjects';
import { useSemesters } from '../hooks/useSemesters';
import { useSemesterSubjects } from '../hooks/useSemesterSubjects';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { 
  getLocalDateStr, 
  getActiveSemester, 
  formatDisplayDate 
} from '../lib/utils';
import {
  addTransactionsBatch,
  deleteTransactionsBatch
} from '../lib/firestore';

export const BulkEntryPage: React.FC = () => {
  const { user } = useAuth();
  const uid = user?.uid || '';

  // Real-time hooks
  const { friends } = useFriends(uid);
  const { subjects } = useSubjects(uid);
  const { semesters } = useSemesters(uid);
  const { semesterSubjects } = useSemesterSubjects(uid);
  const { showToast } = useToast();

  // Date defaults: From = first day of current month, To = today
  const getFirstDayOfMonthStr = () => {
    const d = new Date();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    return `${year}-${month}-01`;
  };

  // Form states
  const [friendId, setFriendId] = useState('');
  const [semesterId, setSemesterId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [type, setType] = useState<'Given' | 'Received'>('Given');
  const [fromDate, setFromDate] = useState(getFirstDayOfMonthStr());
  const [toDate, setToDate] = useState(getLocalDateStr());
  const [notes, setNotes] = useState('');

  // Weekdays selected
  const [selectedDays, setSelectedDays] = useState<string[]>(['Mon', 'Tue', 'Wed', 'Thu', 'Fri']);
  const weekdaysList = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

  // Exclude dates list
  const [excludeDateInput, setExcludeDateInput] = useState('');
  const [excludedDates, setExcludedDates] = useState<string[]>([]);
  const [excludeDateError, setExcludeDateError] = useState<string | null>(null);

  // Validation errors
  const [errors, setErrors] = useState<{
    friend?: string;
    subject?: string;
    semester?: string;
    dateRange?: string;
  }>({});
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Set default semester
  useEffect(() => {
    if (semesters.length > 0 && !semesterId) {
      const active = getActiveSemester(semesters);
      if (active) {
        setSemesterId(active.id);
      }
    }
  }, [semesters, semesterId]);

  // Filter semesters to non-archived
  const nonArchivedSemesters = useMemo(() => {
    return semesters.filter(s => !s.isArchived);
  }, [semesters]);

  // Filter subjects to selected semester's subjects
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

  // Handle adding an excluded date
  const handleAddExcludeDate = () => {
    setExcludeDateError(null);
    if (!excludeDateInput) return;

    if (!fromDate || !toDate) {
      setExcludeDateError('Please select a date range first.');
      return;
    }

    if (excludeDateInput < fromDate || excludeDateInput > toDate) {
      setExcludeDateError('Excluded date must be within the From-To range.');
      return;
    }

    if (excludedDates.includes(excludeDateInput)) {
      setExcludeDateInput('');
      return;
    }

    setExcludedDates(prev => [...prev, excludeDateInput].sort());
    setExcludeDateInput('');
  };

  // Remove excluded date
  const handleRemoveExcludeDate = (dateStr: string) => {
    setExcludedDates(prev => prev.filter(d => d !== dateStr));
  };

  // Live matching dates generator
  const scheduledDates = useMemo(() => {
    if (!fromDate || !toDate || fromDate > toDate) return [];

    const dates: string[] = [];
    const current = new Date(fromDate);
    const end = new Date(toDate);

    // Normalize hours to avoid timezone shifts during loop
    current.setHours(12, 0, 0, 0);
    end.setHours(12, 0, 0, 0);

    const getDayIndex = (day: string) => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(day);
    const selectedDayIndexes = selectedDays.map(day => getDayIndex(day));

    while (current <= end) {
      const dayOfWeek = current.getDay(); // 0 = Sun, 1 = Mon, etc.
      if (selectedDayIndexes.includes(dayOfWeek)) {
        const dateStr = current.toISOString().split('T')[0];
        if (!excludedDates.includes(dateStr)) {
          dates.push(dateStr);
        }
      }
      current.setDate(current.getDate() + 1);
    }
    return dates;
  }, [fromDate, toDate, selectedDays, excludedDates]);

  // Submit handler
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});
    setGeneralError(null);

    // Field-level validation
    const newErrors: typeof errors = {};
    if (!friendId) newErrors.friend = 'Classmate is required.';
    if (!subjectId) newErrors.subject = 'Subject is required.';
    if (!semesterId) newErrors.semester = 'Semester term is required.';
    
    if (!fromDate || !toDate) {
      newErrors.dateRange = 'Date range is required.';
    } else if (fromDate > toDate) {
      newErrors.dateRange = 'Start date must be less than or equal to end date.';
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    if (scheduledDates.length === 0) {
      setGeneralError('No dates match your selection.');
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

      const txsToSave = scheduledDates.map(dateStr => ({
        date: dateStr,
        friendId,
        friendName,
        subjectId,
        subjectName,
        semesterId,
        semesterName,
        type,
        notes: notes.trim()
      }));

      // 5. Call addTransactionsBatch(uid, transactions array)
      const newTxIds = await addTransactionsBatch(uid, txsToSave);

      // 6. Show toast "X proxies logged!" with Undo button (10s)
      showToast(`${scheduledDates.length} proxies logged!`, {
        duration: 10000,
        undoCallback: async () => {
          try {
            // 7. Undo: call deleteTransactionsBatch(uid, newTxIds)
            await deleteTransactionsBatch(uid, newTxIds);
            showToast('Bulk logging undone.');
          } catch (err) {
            console.error(err);
            showToast('Failed to undo bulk logging.');
          }
        }
      });

      // 8. Reset form
      setFriendId('');
      setSubjectId('');
      setNotes('');
      setExcludedDates([]);
      setExcludeDateInput('');
      setSelectedDays(['Mon', 'Tue', 'Wed', 'Thu', 'Fri']);
      setFromDate(getFirstDayOfMonthStr());
      setToDate(getLocalDateStr());
    } catch (err) {
      console.error(err);
      setGeneralError('An error occurred during bulk logging. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div style={{ boxSizing: 'border-box', padding: '20px 0' }}>
      <div className="card" style={{ maxWidth: '700px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '24px' }}>
        {/* Header */}
        <div>
          <h2 style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>Bulk Entry</h2>
          <p style={{ fontSize: '13px', color: 'var(--text-secondary)', margin: '4px 0 0 0' }}>
            Log multiple proxy entries across a date range
          </p>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          
          {/* 1. Friend Selector */}
          <div className="form-group">
            <label className="form-label" htmlFor="bulk-friend">Friend / Classmate *</label>
            <select
              id="bulk-friend"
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
          </div>

          {/* 3. Semester Selector */}
          <div className="form-group">
            <label className="form-label" htmlFor="bulk-semester">Semester Term *</label>
            <select
              id="bulk-semester"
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

          {/* 2. Subject Selector (filtered to selected semester) */}
          <div className="form-group">
            <label className="form-label" htmlFor="bulk-subject">Subject Course *</label>
            <select
              id="bulk-subject"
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

          {/* 4. Type toggle pill group */}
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

          {/* 5. Date Range: From + To side-by-side */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
            <div className="form-group">
              <label className="form-label" htmlFor="bulk-from">From *</label>
              <input
                id="bulk-from"
                type="date"
                className="form-control"
                value={fromDate}
                onChange={e => setFromDate(e.target.value)}
                disabled={isSubmitting}
              />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="bulk-to">To *</label>
              <input
                id="bulk-to"
                type="date"
                className="form-control"
                value={toDate}
                onChange={e => setToDate(e.target.value)}
                disabled={isSubmitting}
              />
            </div>
          </div>
          {errors.dateRange && <span className="form-error" style={{ marginTop: '-12px' }}>{errors.dateRange}</span>}

          {/* 6. Days of Week checkbox grid (2 rows x 4 cols) */}
          <div className="form-group">
            <label className="form-label">Days of Week *</label>
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(4, 1fr)',
              gap: '10px',
              marginTop: '4px'
            }}>
              {weekdaysList.map(day => {
                const isChecked = selectedDays.includes(day);
                return (
                  <label
                    key={day}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      padding: '8px 12px',
                      border: '1px solid var(--border)',
                      borderRadius: 'var(--radius-md)',
                      backgroundColor: isChecked ? 'var(--primary)' : 'var(--background)',
                      color: isChecked ? '#FFFFFF' : 'var(--text-secondary)',
                      fontWeight: 600,
                      cursor: isSubmitting ? 'not-allowed' : 'pointer',
                      textAlign: 'center',
                      userSelect: 'none',
                      fontSize: '13px',
                      boxShadow: isChecked ? 'var(--shadow-sm)' : 'none',
                      transition: 'var(--transition-fast)'
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={isChecked}
                      disabled={isSubmitting}
                      onChange={() => {
                        if (isChecked) {
                          setSelectedDays(prev => prev.filter(d => d !== day));
                        } else {
                          setSelectedDays(prev => [...prev, day]);
                        }
                      }}
                      style={{ display: 'none' }}
                    />
                    {day}
                  </label>
                );
              })}
            </div>
          </div>

          {/* 7. Exclude Dates tag input */}
          <div className="form-group">
            <label className="form-label">Exclude Dates (Holidays / Cancellations)</label>
            <div style={{ display: 'flex', gap: '10px' }}>
              <input
                type="date"
                className="form-control"
                value={excludeDateInput}
                onChange={e => setExcludeDateInput(e.target.value)}
                disabled={isSubmitting}
                style={{ flex: 1 }}
              />
              <button
                type="button"
                className="btn btn-outline"
                onClick={handleAddExcludeDate}
                disabled={isSubmitting}
              >
                Add
              </button>
            </div>
            {excludeDateError && <span className="form-error">{excludeDateError}</span>}

            {/* Excluded date chips */}
            {excludedDates.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '10px' }}>
                {excludedDates.map(dateStr => (
                  <span
                    key={dateStr}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      backgroundColor: 'var(--primary-light)',
                      color: 'var(--primary)',
                      padding: '4px 10px',
                      borderRadius: 'var(--radius-full)',
                      fontSize: '12px',
                      fontWeight: 600
                    }}
                  >
                    <span>{formatDisplayDate(dateStr)}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveExcludeDate(dateStr)}
                      disabled={isSubmitting}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: 'var(--primary)',
                        cursor: 'pointer',
                        fontWeight: 'bold',
                        padding: 0,
                        fontSize: '14px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center'
                      }}
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* 8. Notes */}
          <div className="form-group">
            <label className="form-label" htmlFor="bulk-notes">Notes (Optional)</label>
            <textarea
              id="bulk-notes"
              className="form-control"
              placeholder="Optional notes about these proxies..."
              rows={3}
              value={notes}
              onChange={e => setNotes(e.target.value.substring(0, 200))}
              disabled={isSubmitting}
            />
            <span style={{ fontSize: '11px', color: 'var(--text-light)', textAlign: 'right', display: 'block', marginTop: '4px' }}>
              {notes.length}/200
            </span>
          </div>

          {/* Live Preview Section */}
          {scheduledDates.length > 0 && (
            <div style={{ 
              padding: '16px', 
              backgroundColor: 'var(--primary-light)', 
              borderRadius: 'var(--radius-md)', 
              border: '1px solid var(--border)',
              marginTop: '8px'
            }}>
              <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--primary)', display: 'block', marginBottom: '8px' }}>
                {scheduledDates.length} dates will be logged
              </span>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center' }}>
                {scheduledDates.slice(0, 5).map(d => (
                  <span key={d} className="badge badge-primary" style={{ fontSize: '11px', padding: '4px 8px' }}>
                    {formatDisplayDate(d)}
                  </span>
                ))}
                {scheduledDates.length > 5 && (
                  <span style={{ fontSize: '12px', color: 'var(--primary)', fontWeight: 600 }}>
                    + {scheduledDates.length - 5} more
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Inline Error Messages */}
          {generalError && <span className="form-error">{generalError}</span>}

          {/* Submit Action */}
          <button
            type="submit"
            className="btn btn-primary"
            disabled={isSubmitting || scheduledDates.length === 0}
            style={{ width: '100%', marginTop: '10px' }}
          >
            <Layers size={16} />
            <span>
              {isSubmitting 
                ? 'Logging Batch...' 
                : `Log ${scheduledDates.length} Proxies`
              }
            </span>
          </button>
        </form>
      </div>
    </div>
  );
};

export default BulkEntryPage;
