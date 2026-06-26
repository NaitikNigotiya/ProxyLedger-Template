import React, { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Archive } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useSemesters } from '../hooks/useSemesters';
import { EmptyState } from '../components/ui/EmptyState';

export const ArchivePage: React.FC = () => {
  const { user } = useAuth();
  const uid = user?.uid || '';
  const { semesters } = useSemesters(uid);
  const navigate = useNavigate();

  // Filter for archived semesters
  const archivedSemesters = useMemo(() => {
    return semesters.filter(s => s.isArchived);
  }, [semesters]);

  const hasArchived = archivedSemesters.length > 0;

  // Safe date formatting helper
  const formatDisplayTimestamp = (timestamp: any): string => {
    if (!timestamp) return '';
    let date: Date;
    if (typeof timestamp.toDate === 'function') {
      date = timestamp.toDate();
    } else if (timestamp instanceof Date) {
      date = timestamp;
    } else {
      date = new Date(timestamp);
    }
    if (isNaN(date.getTime())) return '';
    return date.toLocaleDateString('en-US', { day: '2-digit', month: 'short', year: 'numeric' });
  };

  return (
    <div className="archive-container page-enter" style={{ boxSizing: 'border-box' }}>
      <style>{`
        .archive-grid-layout {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 20px;
        }
        @media (max-width: 768px) {
          .archive-grid-layout {
            grid-template-columns: 1fr !important;
          }
        }
      `}</style>

      {/* Header */}
      <div className="page-header" style={{ marginBottom: '24px' }}>
        <div>
          <h1 className="page-title" style={{ margin: 0, fontSize: '24px', fontWeight: 800, color: 'var(--text-primary)' }}>Archived Semesters</h1>
          <p className="page-subtitle" style={{ margin: '4px 0 0 0', fontSize: '14px', color: 'var(--text-secondary)' }}>
            Read-only view of completed semesters
          </p>
        </div>
      </div>

      {/* Grid or Empty State */}
      {!hasArchived ? (
        <EmptyState 
          title="No Archived Semesters"
          description="Archived semesters will appear here"
          icon={<Archive size={48} style={{ color: 'var(--text-light)' }} />}
        />
      ) : (
        <div className="archive-grid-layout">
          {archivedSemesters.map(sem => (
            <div 
              key={sem.id} 
              className="card" 
              style={{ 
                opacity: 0.9, 
                padding: '24px',
                display: 'flex',
                flexDirection: 'column',
                gap: '16px',
                boxSizing: 'border-box'
              }}
            >
              {/* Top Row */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Archive size={16} style={{ color: 'var(--text-secondary)' }} />
                  <span style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-primary)' }}>
                    {sem.name}
                  </span>
                </div>
                <span className="badge badge-neutral">Archived</span>
              </div>

              {/* Stats Row */}
              <div style={{ 
                display: 'grid', 
                gridTemplateColumns: '1fr 1fr', 
                gap: '12px', 
                padding: '12px', 
                backgroundColor: 'var(--background)', 
                borderRadius: 'var(--radius-md)', 
                border: '1px solid var(--border)',
                boxSizing: 'border-box'
              }}>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2px' }}>
                  <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-secondary)' }}>Subjects</span>
                  <span style={{ fontSize: '16px', fontWeight: 700, color: 'var(--text-primary)' }}>
                    {sem.subjectCount || 0}
                  </span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2px' }}>
                  <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-secondary)' }}>Transactions</span>
                  <span style={{ fontSize: '16px', fontWeight: 700, color: 'var(--text-primary)' }}>
                    {sem.transactionCount || 0}
                  </span>
                </div>
              </div>

              {/* Archived date if available */}
              {(sem as any).archivedAt || sem.createdAt ? (
                <div style={{ fontSize: '13px', color: 'var(--text-secondary)', fontWeight: 500 }}>
                  {(sem as any).archivedAt ? (
                    <span>Archived on {formatDisplayTimestamp((sem as any).archivedAt)}</span>
                  ) : (
                    <span>Created on {formatDisplayTimestamp(sem.createdAt)}</span>
                  )}
                </div>
              ) : null}

              {/* View Details Button */}
              <button 
                className="btn btn-outline btn-sm" 
                style={{ width: '100%', marginTop: 'auto' }}
                onClick={() => navigate(`/semesters/${sem.id}`)}
              >
                View Details
              </button>

            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default ArchivePage;
