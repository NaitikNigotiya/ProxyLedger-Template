import React, { useMemo, useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { 
  ChevronLeft, 
  BookOpen, 
  ArrowUpRight, 
  ArrowDownLeft, 
  TrendingUp, 
  TrendingDown, 
  Activity, 
  Calendar, 
  Search,
  ChevronUp,
  ChevronDown
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useFriends } from '../hooks/useFriends';
import { useTransactions } from '../hooks/useTransactions';
import { useSubjects } from '../hooks/useSubjects';
import { useSemesters } from '../hooks/useSemesters';
import { useSemesterSubjects } from '../hooks/useSemesterSubjects';
import { EmptyState } from '../components/ui/EmptyState';
import { formatDisplayDate, getInitials } from '../lib/utils';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  ResponsiveContainer
} from 'recharts';

export const SubjectDetailPage: React.FC = () => {
  const { id: subjectId = '' } = useParams<{ id?: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const uid = user?.uid || '';

  // Real-time hooks
  const { friends } = useFriends(uid);
  const { transactions } = useTransactions(uid);
  const { subjects } = useSubjects(uid);
  const { semesters } = useSemesters(uid);
  const { semesterSubjects } = useSemesterSubjects(uid);

  // Find current subject
  const subject = useMemo(() => {
    return subjects.find(s => s.id === subjectId);
  }, [subjects, subjectId]);

  // Semester dropdown options: get semesters this subject is assigned to
  const assignedSemesterIds = useMemo(() => {
    return semesterSubjects
      .filter(ss => ss.subjectId === subjectId)
      .map(ss => ss.semesterId);
  }, [semesterSubjects, subjectId]);

  const assignedSemesters = useMemo(() => {
    return semesters.filter(sem => assignedSemesterIds.includes(sem.id));
  }, [semesters, assignedSemesterIds]);

  // Selected semester filter state (default: "all")
  const [selectedSemesterId, setSelectedSemesterId] = useState<string>('all');

  // Derived transactions for this subject
  const subjectTransactions = useMemo(() => {
    return transactions.filter(t => t.subjectId === subjectId);
  }, [transactions, subjectId]);

  // Filtered transactions by selected semester
  const filteredTransactions = useMemo(() => {
    if (selectedSemesterId === 'all') {
      return subjectTransactions;
    }
    return subjectTransactions.filter(t => t.semesterId === selectedSemesterId);
  }, [subjectTransactions, selectedSemesterId]);

  // Stats calculations
  const stats = useMemo(() => {
    const total = filteredTransactions.length;
    const given = filteredTransactions.filter(t => t.type === 'Given').length;
    const received = filteredTransactions.filter(t => t.type === 'Received').length;
    const balance = given - received;
    return { total, given, received, balance };
  }, [filteredTransactions]);

  // Monthly activity chart data (Given vs Received for the last 6 months) (Chart 1)
  const monthlyActivityData = useMemo(() => {
    if (filteredTransactions.length === 0) return [];
    
    const monthsData = [];
    const now = new Date();

    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const monthYearStr = d.toLocaleString('en-US', { month: 'short', year: '2-digit' });
      const monthIndex = d.getMonth();
      const year = d.getFullYear();

      // Filter transactions in this month/year
      const monthTxs = filteredTransactions.filter(t => {
        const txDate = new Date(t.date);
        return txDate.getMonth() === monthIndex && txDate.getFullYear() === year;
      });

      const given = monthTxs.filter(t => t.type === 'Given').length;
      const received = monthTxs.filter(t => t.type === 'Received').length;

      monthsData.push({
        month: monthYearStr,
        Given: given,
        Received: received
      });
    }

    return monthsData;
  }, [filteredTransactions]);

  // Top friends by transaction count in this subject (Chart 2)
  const topFriendsData = useMemo(() => {
    const counts: { [friendId: string]: { friendName: string; count: number } } = {};
    filteredTransactions.forEach(t => {
      const fId = t.friendId;
      const fName = t.friendName || 'Unknown Classmate';
      if (!counts[fId]) {
        counts[fId] = { friendName: fName, count: 0 };
      }
      counts[fId].count += 1;
    });

    return Object.values(counts)
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);
  }, [filteredTransactions]);

  // Table Friend breakdown list
  const friendBreakdownData = useMemo(() => {
    const dataMap: { 
      [friendId: string]: { 
        friendId: string;
        friendName: string;
        avatarColor: string;
        given: number;
        received: number;
        balance: number;
        lastActivity: string;
      } 
    } = {};

    filteredTransactions.forEach(t => {
      const fId = t.friendId;
      const fName = t.friendName || 'Unknown Classmate';
      if (!dataMap[fId]) {
        const foundFriend = friends.find(f => f.id === fId);
        const avatarColor = foundFriend?.avatarColor || foundFriend?.colorAvatar || '#6C5CE7';
        
        dataMap[fId] = {
          friendId: fId,
          friendName: fName,
          avatarColor,
          given: 0,
          received: 0,
          balance: 0,
          lastActivity: t.date
        };
      }

      if (t.type === 'Given') {
        dataMap[fId].given += 1;
        dataMap[fId].balance += 1;
      } else {
        dataMap[fId].received += 1;
        dataMap[fId].balance -= 1;
      }

      // Update last activity if this transaction is newer
      if (t.date > dataMap[fId].lastActivity) {
        dataMap[fId].lastActivity = t.date;
      }
    });

    return Object.values(dataMap);
  }, [filteredTransactions, friends]);

  // Sorting state for Breakdown Table
  const [sortField, setSortField] = useState<'friendName' | 'given' | 'received' | 'balance' | 'lastActivity'>('friendName');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');

  const handleSort = (field: typeof sortField) => {
    if (sortField === field) {
      setSortDirection(prev => prev === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  const sortedBreakdownData = useMemo(() => {
    const sorted = [...friendBreakdownData];
    sorted.sort((a, b) => {
      let valA: any = a[sortField];
      let valB: any = b[sortField];

      if (typeof valA === 'string') {
        valA = valA.toLowerCase();
        valB = valB.toLowerCase();
      }

      if (valA < valB) return sortDirection === 'asc' ? -1 : 1;
      if (valA > valB) return sortDirection === 'asc' ? 1 : -1;
      return 0;
    });
    return sorted;
  }, [friendBreakdownData, sortField, sortDirection]);

  // Handle case where subject is not found
  if (!subject) {
    return (
      <div className="flex-center" style={{ height: '60vh', flexDirection: 'column', gap: '16px' }}>
        <h3 style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-primary)' }}>Subject not found</h3>
        <button className="btn btn-primary" onClick={() => navigate('/subjects')}>
          <ChevronLeft size={16} />
          <span>Back to Subjects</span>
        </button>
      </div>
    );
  }

  // Helper to render sort indicator icons next to headers
  const renderSortIndicator = (field: typeof sortField) => {
    if (sortField !== field) return null;
    return sortDirection === 'asc' ? <ChevronUp size={14} style={{ marginLeft: '4px' }} /> : <ChevronDown size={14} style={{ marginLeft: '4px' }} />;
  };

  return (
    <div style={{ boxSizing: 'border-box' }}>
      {styleSection}
      
      {/* HEADER SECTION */}
      <div className="subject-detail-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <button 
            className="btn-icon" 
            onClick={() => navigate('/subjects')}
            title="Back to Subjects"
            style={{ width: '40px', height: '40px', borderRadius: 'var(--radius-md)' }}
          >
            <ChevronLeft size={20} />
          </button>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{ padding: '10px', backgroundColor: 'var(--primary-light)', color: 'var(--primary)', borderRadius: 'var(--radius-md)', display: 'inline-flex' }}>
              <BookOpen size={22} />
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
              <h1 style={{ fontSize: '24px', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
                {subject.name}
              </h1>
              {subject.code && (
                <span className="badge badge-neutral" style={{ fontSize: '12px', padding: '4px 10px', fontWeight: 600 }}>
                  {subject.code}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Semester Filter Dropdown */}
        <div>
          <select
            value={selectedSemesterId}
            onChange={e => setSelectedSemesterId(e.target.value)}
            className="form-control"
            style={{ width: 'auto', minWidth: '180px', height: '40px', fontWeight: 600 }}
          >
            <option value="all">All Semesters</option>
            {assignedSemesters.map(sem => (
              <option key={sem.id} value={sem.id}>{sem.name}</option>
            ))}
          </select>
        </div>
      </div>

      {/* STATS ROW */}
      <div className="stats-cards-grid" style={{ marginBottom: '24px' }}>
        {/* Total Card */}
        <div className="card" style={{ display: 'flex', alignItems: 'center', gap: '16px', padding: '20px' }}>
          <div style={{ padding: '12px', backgroundColor: 'var(--primary-light)', color: 'var(--primary)', borderRadius: 'var(--radius-md)' }}>
            <Activity size={22} />
          </div>
          <div>
            <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.05em', display: 'block', marginBottom: '4px' }}>
              Total Transactions
            </span>
            <span style={{ fontSize: '26px', fontWeight: 800, color: 'var(--text-primary)' }}>{stats.total}</span>
          </div>
        </div>

        {/* Given Card */}
        <div className="card" style={{ display: 'flex', alignItems: 'center', gap: '16px', padding: '20px' }}>
          <div style={{ padding: '12px', backgroundColor: 'var(--success-light)', color: 'var(--success)', borderRadius: 'var(--radius-md)' }}>
            <ArrowUpRight size={22} />
          </div>
          <div>
            <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.05em', display: 'block', marginBottom: '4px' }}>
              Proxies Given
            </span>
            <span style={{ fontSize: '26px', fontWeight: 800, color: 'var(--success)' }}>{stats.given}</span>
          </div>
        </div>

        {/* Received Card */}
        <div className="card" style={{ display: 'flex', alignItems: 'center', gap: '16px', padding: '20px' }}>
          <div style={{ padding: '12px', backgroundColor: 'var(--info-light)', color: 'var(--info)', borderRadius: 'var(--radius-md)' }}>
            <ArrowDownLeft size={22} />
          </div>
          <div>
            <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.05em', display: 'block', marginBottom: '4px' }}>
              Proxies Received
            </span>
            <span style={{ fontSize: '26px', fontWeight: 800, color: 'var(--info)' }}>{stats.received}</span>
          </div>
        </div>
      </div>

      {/* CHARTS GRID (2 columns) */}
      <div className="charts-cards-grid" style={{ marginBottom: '24px' }}>
        
        {/* Chart 1: Monthly Subject Activity */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column' }}>
          <h3 className="card-title" style={{ marginBottom: '16px' }}>Monthly Subject Activity</h3>
          {filteredTransactions.length === 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '280px', color: 'var(--text-light)', fontStyle: 'italic', textAlign: 'center' }}>
              <Calendar size={32} style={{ opacity: 0.5, marginBottom: '8px' }} />
              <span>No transaction activity to show monthly breakdown</span>
            </div>
          ) : (
            <div style={{ width: '100%', height: 280 }}>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '16px', marginBottom: '12px', fontSize: '11px', fontWeight: 700 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ width: '12px', height: '12px', backgroundColor: 'var(--primary)', borderRadius: '3px' }}></span>
                  <span style={{ color: 'var(--text-secondary)' }}>Given</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ width: '12px', height: '12px', backgroundColor: 'var(--info)', borderRadius: '3px' }}></span>
                  <span style={{ color: 'var(--text-secondary)' }}>Received</span>
                </div>
              </div>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthlyActivityData} margin={{ top: 5, right: 5, left: -25, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                  <XAxis dataKey="month" stroke="var(--text-light)" fontSize={11} tickLine={false} axisLine={false} />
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
                  <Bar dataKey="Given" fill="var(--primary)" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Received" fill="var(--info)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Chart 2: Top Friends in Subject */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column' }}>
          <h3 className="card-title" style={{ marginBottom: '16px' }}>Top Friends in Subject</h3>
          {filteredTransactions.length === 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '280px', color: 'var(--text-light)', fontStyle: 'italic', textAlign: 'center' }}>
              <Search size={32} style={{ opacity: 0.5, marginBottom: '8px' }} />
              <span>No transactions logged in this subject</span>
            </div>
          ) : (
            <div style={{ width: '100%', height: 280 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart 
                  data={topFriendsData} 
                  layout="vertical" 
                  margin={{ top: 5, right: 5, left: -10, bottom: 5 }}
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
                    dataKey="friendName" 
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

      {/* BOTTOM SECTION: Subject Breakdown */}
      <div className="card table-card" style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden', padding: 0 }}>
        <div style={{ padding: '24px 24px 16px 24px' }}>
          <h3 className="card-title" style={{ margin: 0 }}>Subject Breakdown</h3>
          <p style={{ fontSize: '13.5px', color: 'var(--text-secondary)', margin: '4px 0 0 0' }}>
            Classmate transaction volumes and net balances for this subject.
          </p>
        </div>

        {sortedBreakdownData.length === 0 ? (
          <div style={{ padding: '48px 24px', textAlign: 'center' }}>
            <EmptyState
              title="No Classmates Registered"
              description="No classmate transactions have been logged in this subject yet."
              icon={<Search size={40} style={{ color: 'var(--text-light)' }} />}
            />
          </div>
        ) : (
          <div className="table-container">
            <table className="custom-table">
              <thead>
                <tr>
                  <th onClick={() => handleSort('friendName')} style={{ cursor: 'pointer', userSelect: 'none' }}>
                    <div style={{ display: 'flex', alignItems: 'center' }}>
                      Classmate {renderSortIndicator('friendName')}
                    </div>
                  </th>
                  <th onClick={() => handleSort('given')} style={{ cursor: 'pointer', userSelect: 'none' }}>
                    <div style={{ display: 'flex', alignItems: 'center' }}>
                      Given {renderSortIndicator('given')}
                    </div>
                  </th>
                  <th onClick={() => handleSort('received')} style={{ cursor: 'pointer', userSelect: 'none' }}>
                    <div style={{ display: 'flex', alignItems: 'center' }}>
                      Received {renderSortIndicator('received')}
                    </div>
                  </th>
                  <th onClick={() => handleSort('balance')} style={{ cursor: 'pointer', userSelect: 'none' }}>
                    <div style={{ display: 'flex', alignItems: 'center' }}>
                      Balance {renderSortIndicator('balance')}
                    </div>
                  </th>
                  <th onClick={() => handleSort('lastActivity')} style={{ cursor: 'pointer', userSelect: 'none' }}>
                    <div style={{ display: 'flex', alignItems: 'center' }}>
                      Last Activity {renderSortIndicator('lastActivity')}
                    </div>
                  </th>
                </tr>
              </thead>
              <tbody>
                {sortedBreakdownData.map(row => {
                  const isPositive = row.balance > 0;
                  const isNegative = row.balance < 0;
                  
                  return (
                    <tr key={row.friendId}>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                          <div style={{
                            width: '32px',
                            height: '32px',
                            borderRadius: '50%',
                            backgroundColor: row.avatarColor,
                            color: '#FFFFFF',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: '12px',
                            fontWeight: 700,
                            boxShadow: 'var(--shadow-sm)'
                          }}>
                            {getInitials(row.friendName)}
                          </div>
                          <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                            {row.friendName}
                          </span>
                        </div>
                      </td>
                      <td style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{row.given}</td>
                      <td style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{row.received}</td>
                      <td>
                        <span 
                          style={{ 
                            fontWeight: 800,
                            color: isPositive ? 'var(--success)' : isNegative ? 'var(--danger)' : 'var(--text-secondary)'
                          }}
                        >
                          {isPositive ? `+${row.balance}` : row.balance}
                        </span>
                      </td>
                      <td style={{ fontSize: '13px', color: 'var(--text-secondary)', fontWeight: 500 }}>
                        {formatDisplayDate(row.lastActivity)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

// Styles for the subject details page layout elements
const styleSection = (
  <style>{`
    .subject-detail-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 24px;
      flex-wrap: wrap;
      gap: 16px;
    }
    .stats-cards-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 20px;
    }
    @media (max-width: 900px) {
      .stats-cards-grid {
        grid-template-columns: 1fr;
        gap: 16px;
      }
    }
    .charts-cards-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 24px;
    }
    @media (max-width: 900px) {
      .charts-cards-grid {
        grid-template-columns: 1fr;
        gap: 16px;
      }
    }
  `}</style>
);

export default SubjectDetailPage;
