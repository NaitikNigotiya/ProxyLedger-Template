import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BarChart2,
  Users,
  Calendar,
  ArrowUpDown,
  BookOpen,
  ArrowUpRight,
  ArrowDownLeft,
  TrendingUp,
  TrendingDown,
  Activity,
  Award,
  AlertTriangle,
  Bookmark
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useFriends } from '../hooks/useFriends';
import { useSubjects } from '../hooks/useSubjects';
import { useTransactions } from '../hooks/useTransactions';
import { useSemesters } from '../hooks/useSemesters';
import { EmptyState } from '../components/ui/EmptyState';
import { Friend } from '../types';
import {
  computeFriendStats,
  getReliabilityLabel,
  getInitials,
  formatDisplayDate
} from '../lib/utils';
import {
  BarChart,
  Bar,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  Legend,
  ResponsiveContainer,
  PieChart,
  Pie,
  AreaChart,
  Area,
  ReferenceLine
} from 'recharts';

export const AnalyticsPage: React.FC = () => {
  const { user } = useAuth();
  const uid = user?.uid || '';
  const navigate = useNavigate();

  // Real-time hooks
  const { friends } = useFriends(uid);
  const { subjects } = useSubjects(uid);
  const { allTransactions: transactions } = useTransactions(uid);
  const { semesters } = useSemesters(uid);

  // Filter state
  const [selectedSemesterId, setSelectedSemesterId] = useState<string>('');

  // Sorting state for Per-Friend Standing Table
  const [tableSortField, setTableSortField] = useState<'name' | 'given' | 'received' | 'balance' | 'reliability'>('balance');
  const [tableSortDirection, setTableSortDirection] = useState<'asc' | 'desc'>('desc');

  // --- SEMESTER FILTERED DATA ---
  const filteredTransactions = useMemo(() => {
    if (!selectedSemesterId) return transactions;
    return transactions.filter(t => t.semesterId === selectedSemesterId);
  }, [transactions, selectedSemesterId]);

  // --- INSIGHT 1: MOST HELPFUL FRIEND ---
  const mostHelpfulFriend = useMemo(() => {
    if (filteredTransactions.length === 0 || friends.length === 0) return null;

    // Calculate Given counts for each friend
    const givenCounts: { [friendId: string]: number } = {};
    filteredTransactions.forEach(t => {
      if (t.type === 'Given') {
        givenCounts[t.friendId] = (givenCounts[t.friendId] || 0) + 1;
      }
    });

    let bestFriendId = '';
    let maxGiven = 0;
    Object.entries(givenCounts).forEach(([friendId, count]) => {
      if (count > maxGiven) {
        maxGiven = count;
        bestFriendId = friendId;
      }
    });

    if (!bestFriendId) return null;
    const friendObj = friends.find(f => f.id === bestFriendId);
    if (!friendObj) return null;

    return {
      friend: friendObj,
      count: maxGiven
    };
  }, [filteredTransactions, friends]);

  // --- INSIGHT 2: BIGGEST DEBTOR ---
  const biggestDebtor = useMemo(() => {
    if (friends.length === 0) return null;

    let worstFriendObj: Friend | null = null;
    let worstBalance = 0; // Negative balance

    for (const f of friends) {
      const stats = computeFriendStats(f.id, filteredTransactions);
      if (stats.balance < worstBalance) {
        worstBalance = stats.balance;
        worstFriendObj = f;
      }
    }

    if (!worstFriendObj) return null;

    return {
      friend: worstFriendObj,
      balance: worstBalance
    };
  }, [friends, filteredTransactions]);

  // --- INSIGHT 3: MOST ACTIVE SUBJECT ---
  const mostActiveSubject = useMemo(() => {
    if (filteredTransactions.length === 0 || subjects.length === 0) return null;

    const subjectCounts: { [subjectId: string]: number } = {};
    filteredTransactions.forEach(t => {
      subjectCounts[t.subjectId] = (subjectCounts[t.subjectId] || 0) + 1;
    });

    let bestSubjectId = '';
    let maxCount = 0;
    Object.entries(subjectCounts).forEach(([subjId, count]) => {
      if (count > maxCount) {
        maxCount = count;
        bestSubjectId = subjId;
      }
    });

    if (!bestSubjectId) return null;
    const subjectObj = subjects.find(s => s.id === bestSubjectId);
    if (!subjectObj) return null;

    return {
      subject: subjectObj,
      count: maxCount
    };
  }, [filteredTransactions, subjects]);

  // --- CHART 1: RELIABILITY SCORE DISTRIBUTION ---
  const reliabilityDistributionData = useMemo(() => {
    if (friends.length === 0) return [];

    let reliableCount = 0;
    let fairCount = 0;
    let freeloaderCount = 0;

    friends.forEach(f => {
      const stats = computeFriendStats(f.id, filteredTransactions);
      if (stats.reliability >= 60) {
        reliableCount++;
      } else if (stats.reliability >= 35) {
        fairCount++;
      } else {
        freeloaderCount++;
      }
    });

    return [
      { name: 'Reliable (≥60%)', value: reliableCount, color: 'var(--success)' },
      { name: 'Fair (35-59%)', value: fairCount, color: 'var(--warning)' },
      { name: 'Freeloader (<35%)', value: freeloaderCount, color: 'var(--danger)' }
    ].filter(slice => slice.value > 0); // Hide empty slices
  }, [friends, filteredTransactions]);

  // --- CHART 2: TOP 5 FRIENDS BALANCE ---
  const topFriendsBalanceData = useMemo(() => {
    if (friends.length === 0) return [];

    const data = friends.map(f => {
      const stats = computeFriendStats(f.id, filteredTransactions);
      return {
        name: f.name,
        balance: stats.balance
      };
    })
      .filter(item => item.balance !== 0) // Only non-zero balances
      .sort((a, b) => b.balance - a.balance); // Highest first

    return data.slice(0, 5);
  }, [friends, filteredTransactions]);

  // --- CHART 3: PROXY DISTRIBUTION BY SUBJECT ---
  const subjectDistributionData = useMemo(() => {
    if (filteredTransactions.length === 0) return [];

    const counts: { [subjectId: string]: { name: string; count: number } } = {};
    filteredTransactions.forEach(t => {
      if (!counts[t.subjectId]) {
        counts[t.subjectId] = { name: t.subjectName, count: 0 };
      }
      counts[t.subjectId].count += 1;
    });

    return Object.values(counts)
      .sort((a, b) => b.count - a.count)
      .slice(0, 8); // Top 8 subjects for readability
  }, [filteredTransactions]);

  // --- CHART 4: NET CUMULATIVE BALANCE TREND ---
  const cumulativeBalanceData = useMemo(() => {
    if (filteredTransactions.length === 0) return [];

    // Sort chronologically
    const sortedTxs = [...filteredTransactions].sort((a, b) => a.date.localeCompare(b.date));

    let balance = 0;
    const points = sortedTxs.map(t => {
      balance += (t.type === 'Given' ? 1 : -1);
      return {
        date: t.date,
        balance
      };
    });

    // Group by date to show only latest balance per day
    const groupedPoints: { date: string; balance: number }[] = [];
    points.forEach(p => {
      const existing = groupedPoints.find(item => item.date === p.date);
      if (existing) {
        existing.balance = p.balance;
      } else {
        groupedPoints.push(p);
      }
    });

    return groupedPoints;
  }, [filteredTransactions]);

  // --- HEATMAP: 365 DAYS (UNFILTERED) ---
  const { weeks, monthLabels } = useMemo(() => {
    const today = new Date();
    today.setHours(12, 0, 0, 0);

    const days = [];
    const start = new Date(today);
    // Align to 52 weeks ago, starting on a Sunday
    start.setDate(today.getDate() - 364);
    const startDay = start.getDay();
    start.setDate(start.getDate() - startDay);

    const current = new Date(start);

    // Map of date string -> transaction count (from ALL transactions)
    const txCounts: { [key: string]: number } = {};
    transactions.forEach(t => {
      txCounts[t.date] = (txCounts[t.date] || 0) + 1;
    });

    while (current <= today) {
      const dateStr = current.toISOString().split('T')[0];
      days.push({
        dateStr,
        date: new Date(current),
        count: txCounts[dateStr] || 0
      });
      current.setDate(current.getDate() + 1);
    }

    // Group into 53 weeks of 7 days
    const weekChunks = [];
    for (let i = 0; i < days.length; i += 7) {
      weekChunks.push(days.slice(i, i + 7));
    }

    // Determine month labels for headers
    const labels: { [key: number]: string } = {};
    let lastMonth = -1;
    weekChunks.forEach((week, idx) => {
      const firstDayOfWeek = week[0].date;
      const currentMonth = firstDayOfWeek.getMonth();
      if (currentMonth !== lastMonth) {
        labels[idx] = firstDayOfWeek.toLocaleString('en-US', { month: 'short' });
        lastMonth = currentMonth;
      }
    });

    return { weeks: weekChunks, monthLabels: labels };
  }, [transactions]);

  // --- PER-FRIEND STANDINGS BREAKDOWN (FILTERED) ---
  const friendBreakdownRows = useMemo(() => {
    const rows = friends.map(f => {
      const stats = computeFriendStats(f.id, filteredTransactions);
      const { text: relText, variant: relVariant } = getReliabilityLabel(stats.reliability);
      return {
        id: f.id,
        name: f.name,
        avatarColor: f.avatarColor || f.colorAvatar || '#6C5CE7',
        given: stats.given,
        received: stats.received,
        balance: stats.balance,
        reliability: stats.reliability,
        statusText: relText,
        statusVariant: relVariant
      };
    });

    rows.sort((a, b) => {
      let valA = a[tableSortField];
      let valB = b[tableSortField];

      if (typeof valA === 'string') {
        return tableSortDirection === 'desc'
          ? (valB as string).localeCompare(valA as string)
          : (valA as string).localeCompare(valB as string);
      } else {
        return tableSortDirection === 'desc'
          ? (valB as number) - (valA as number)
          : (valA as number) - (valB as number);
      }
    });

    return rows;
  }, [friends, filteredTransactions, tableSortField, tableSortDirection]);

  // Sort toggle handler
  const handleSort = (field: typeof tableSortField) => {
    if (tableSortField === field) {
      setTableSortDirection(prev => prev === 'asc' ? 'desc' : 'asc');
    } else {
      setTableSortField(field);
      setTableSortDirection('desc');
    }
  };

  const renderChartEmptyState = () => (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '240px', gap: '12px', textAlign: 'center' }}>
      <BarChart2 size={36} style={{ color: 'var(--text-light)' }} />
      <div>
        <h4 style={{ fontSize: '14px', fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>No data yet</h4>
        <p style={{ fontSize: '12px', color: 'var(--text-secondary)', margin: '4px 0 0 0' }}>Add transactions to populate this chart</p>
      </div>
    </div>
  );

  const dayLabels = ['', 'Mon', '', 'Wed', '', 'Fri', ''];

  return (
    <div style={{ boxSizing: 'border-box' }}>
      {/* Custom local styling overrides */}
      <style>{`
        .analytics-filter-container {
          background-color: var(--card);
          border: 1px solid var(--border);
          border-radius: var(--radius-md);
          padding: 16px 24px;
          margin-bottom: 24px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 16px;
        }
        .analytics-select {
          background-color: var(--background);
          border: 1px solid var(--border);
          border-radius: var(--radius-sm);
          color: var(--text-primary);
          padding: 8px 16px;
          font-size: 14px;
          font-weight: 600;
          outline: none;
          cursor: pointer;
          min-width: 200px;
          transition: var(--transition-fast);
        }
        .analytics-select:focus {
          border-color: var(--primary);
        }
        .insights-grid {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 24px;
          margin-bottom: 24px;
        }
        .insight-card {
          border-radius: var(--radius-md);
          padding: 24px;
          display: flex;
          flex-direction: column;
          gap: 12px;
          position: relative;
          overflow: hidden;
          transition: var(--transition-normal);
        }
        .insight-card:hover {
          transform: translateY(-2px);
        }
        .insight-card.success-card {
          background-color: var(--success-light);
          border: 1px solid var(--success);
        }
        .insight-card.danger-card {
          background-color: var(--danger-light);
          border: 1px solid var(--danger);
        }
        .insight-card.info-card {
          background-color: var(--info-light);
          border: 1px solid var(--info);
        }
        .insight-label {
          font-size: 13px;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.5px;
        }
        .insight-card.success-card .insight-label { color: var(--success); }
        .insight-card.danger-card .insight-label { color: var(--danger); }
        .insight-card.info-card .insight-label { color: var(--info); }
        
        .insight-content {
          display: flex;
          align-items: center;
          gap: 12px;
        }
        .insight-avatar {
          width: 44px;
          height: 44px;
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          color: #FFFFFF;
          font-size: 15px;
          font-weight: 700;
          box-shadow: var(--shadow-sm);
        }
        .insight-name {
          font-size: 18px;
          font-weight: 700;
          color: var(--text-primary);
        }
        .insight-subtext {
          font-size: 13px;
          color: var(--text-secondary);
          margin-top: 2px;
        }
        .analytics-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 24px;
          margin-bottom: 24px;
        }
        .chart-card {
          background-color: var(--card);
          border: 1px solid var(--border);
          border-radius: var(--radius-md);
          padding: 24px;
          display: flex;
          flex-direction: column;
          gap: 16px;
          box-sizing: border-box;
          height: 380px;
        }
        .chart-header {
          display: flex;
          flex-direction: column;
        }
        .chart-title {
          font-size: 16px;
          font-weight: 700;
          color: var(--text-primary);
          margin: 0;
        }
        .chart-subtitle {
          font-size: 12px;
          color: var(--text-secondary);
          margin: 4px 0 0 0;
        }
        
        .heatmap-card {
          background-color: var(--card);
          border: 1px solid var(--border);
          border-radius: var(--radius-md);
          padding: 24px;
          margin-bottom: 24px;
          box-sizing: border-box;
        }
        .heatmap-scroll-container {
          display: flex;
          flex-direction: column;
          width: 100%;
          overflow-x: auto;
          box-sizing: border-box;
          padding-bottom: 8px;
        }
        .heatmap-grid {
          display: flex;
          gap: 3px;
        }
        .heatmap-column {
          display: flex;
          flex-direction: column;
          gap: 3px;
        }
        .heatmap-cell {
          width: 14px;
          height: 14px;
          border-radius: 3px;
          transition: transform 0.15s cubic-bezier(0.4, 0, 0.2, 1);
          cursor: pointer;
          box-sizing: border-box;
        }
        .heatmap-cell:hover {
          transform: scale(1.25);
          z-index: 10;
        }
        
        .sortable-header {
          cursor: pointer;
          user-select: none;
          transition: var(--transition-fast);
        }
        .sortable-header:hover {
          color: var(--primary);
        }
        .sort-indicator {
          display: inline-flex;
          align-items: center;
          margin-left: 4px;
        }
        
        @media (max-width: 1024px) {
          .insights-grid {
            grid-template-columns: 1fr;
            gap: 16px;
          }
          .analytics-grid {
            grid-template-columns: 1fr;
            gap: 20px;
          }
        }
        @media (max-width: 600px) {
          .analytics-filter-container {
            flex-direction: column;
            align-items: stretch;
          }
          .analytics-select {
            width: 100%;
          }
        }
      `}</style>

      {/* Header */}
      <div className="page-header" style={{ marginBottom: '24px' }}>
        <div>
          <h1 className="page-title" style={{ margin: 0, fontSize: '24px', fontWeight: 800, color: 'var(--text-primary)' }}>Analytics</h1>
          <p className="page-subtitle" style={{ margin: '4px 0 0 0', fontSize: '14px', color: 'var(--text-secondary)' }}>
            Deep intelligence summaries, classmate standing sheets, and cumulative transaction calendars.
          </p>
        </div>
      </div>

      {/* SEMESTER FILTER */}
      <div className="analytics-filter-container">
        <div>
          <span style={{ fontSize: '14px', fontWeight: 700, color: 'var(--text-primary)' }}>Active Filter</span>
          <p style={{ fontSize: '12px', color: 'var(--text-secondary)', margin: '2px 0 0 0' }}>Select academic term to adjust insights, charts and standings</p>
        </div>
        <select
          className="analytics-select"
          value={selectedSemesterId}
          onChange={(e) => setSelectedSemesterId(e.target.value)}
        >
          <option value="">All Semesters</option>
          {semesters.map(sem => (
            <option key={sem.id} value={sem.id}>{sem.name}</option>
          ))}
        </select>
      </div>

      {/* TOP INSIGHTS ROW */}
      <div className="insights-grid">
        {/* Insight 1: Most Helpful Friend */}
        <div className="insight-card success-card">
          <div className="insight-label">Most Helpful Friend</div>
          <div className="insight-content">
            {mostHelpfulFriend ? (
              <>
                <div
                  className="insight-avatar"
                  style={{ backgroundColor: mostHelpfulFriend.friend.avatarColor || mostHelpfulFriend.friend.colorAvatar || '#10B981' }}
                >
                  {getInitials(mostHelpfulFriend.friend.name)}
                </div>
                <div>
                  <div className="insight-name">{mostHelpfulFriend.friend.name}</div>
                  <div className="insight-subtext">{mostHelpfulFriend.count} proxies given</div>
                </div>
              </>
            ) : (
              <div>
                <div className="insight-name" style={{ color: 'var(--text-secondary)', fontSize: '15px' }}>No proxies given yet</div>
                <div className="insight-subtext">Record a Given proxy to highlight</div>
              </div>
            )}
          </div>
        </div>

        {/* Insight 2: Biggest Debtor */}
        <div className="insight-card danger-card">
          <div className="insight-label">Biggest Debtor</div>
          <div className="insight-content">
            {biggestDebtor ? (
              <>
                <div
                  className="insight-avatar"
                  style={{ backgroundColor: biggestDebtor.friend.avatarColor || biggestDebtor.friend.colorAvatar || '#EF4444' }}
                >
                  {getInitials(biggestDebtor.friend.name)}
                </div>
                <div>
                  <div className="insight-name">{biggestDebtor.friend.name}</div>
                  <div className="insight-subtext">Balance: {biggestDebtor.balance}</div>
                </div>
              </>
            ) : (
              <div>
                <div className="insight-name" style={{ color: 'var(--text-secondary)', fontSize: '15px' }}>No debtors!</div>
                <div className="insight-subtext">Everyone is balanced or positive</div>
              </div>
            )}
          </div>
        </div>

        {/* Insight 3: Most Active Subject */}
        <div className="insight-card info-card">
          <div className="insight-label">Most Active Subject</div>
          <div className="insight-content">
            {mostActiveSubject ? (
              <>
                <div className="insight-avatar" style={{ backgroundColor: 'var(--info)' }}>
                  <Bookmark size={18} />
                </div>
                <div>
                  <div className="insight-name">{mostActiveSubject.subject.name}</div>
                  <div className="insight-subtext">{mostActiveSubject.count} total proxies</div>
                </div>
              </>
            ) : (
              <div>
                <div className="insight-name" style={{ color: 'var(--text-secondary)', fontSize: '15px' }}>No active subjects</div>
                <div className="insight-subtext">Log proxies to see top courses</div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* CHARTS GRID */}
      <div className="analytics-grid">

        {/* Chart 1 — Reliability Score Distribution */}
        <div className="chart-card">
          <div className="chart-header">
            <h3 className="chart-title">Reliability Score Distribution</h3>
            <p className="chart-subtitle">Friend distribution across classroom standing categories</p>
          </div>
          {reliabilityDistributionData.length === 0 ? renderChartEmptyState() : (
            <div style={{ width: '100%', height: 260, position: 'relative' }}>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={reliabilityDistributionData}
                    cx="50%"
                    cy="45%"
                    innerRadius={60}
                    outerRadius={90}
                    paddingAngle={3}
                    dataKey="value"
                  >
                    {reliabilityDistributionData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <RechartsTooltip
                    contentStyle={{
                      backgroundColor: 'var(--card)',
                      borderColor: 'var(--border)',
                      borderRadius: 'var(--radius-md)',
                      color: 'var(--text-primary)',
                      fontSize: '12px'
                    }}
                  />
                  <Legend verticalAlign="bottom" height={36} iconType="circle" wrapperStyle={{ fontSize: '11px', fontWeight: 600 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Chart 2 — Top 5 Friends Balance */}
        <div className="chart-card">
          <div className="chart-header">
            <h3 className="chart-title">Top 5 Friends Balance</h3>
            <p className="chart-subtitle">Classmates with largest net exchange standings</p>
          </div>
          {topFriendsBalanceData.length === 0 ? renderChartEmptyState() : (
            <div style={{ width: '100%', height: 260 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  layout="vertical"
                  data={topFriendsBalanceData}
                  margin={{ top: 10, right: 20, left: 10, bottom: 5 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" horizontal={false} />
                  <XAxis
                    type="number"
                    stroke="var(--text-light)"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(v) => v > 0 ? `+${v}` : String(v)}
                  />
                  <YAxis dataKey="name" type="category" stroke="var(--text-light)" fontSize={11} tickLine={false} axisLine={false} width={80} />
                  <RechartsTooltip
                    contentStyle={{
                      backgroundColor: 'var(--card)',
                      borderColor: 'var(--border)',
                      borderRadius: 'var(--radius-md)',
                      fontSize: '12px',
                      color: 'var(--text-primary)'
                    }}
                    formatter={(value: any) => [value > 0 ? `+${value}` : String(value), 'Balance']}
                  />
                  <Bar dataKey="balance" barSize={16} radius={[0, 4, 4, 0]}>
                    {topFriendsBalanceData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.balance > 0 ? 'var(--success)' : 'var(--danger)'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Chart 3 — Proxy Distribution by Subject */}
        <div className="chart-card">
          <div className="chart-header">
            <h3 className="chart-title">Proxy Distribution by Subject</h3>
            <p className="chart-subtitle">Transaction frequencies segmented by academic courses</p>
          </div>
          {subjectDistributionData.length === 0 ? renderChartEmptyState() : (
            <div style={{ width: '100%', height: 260 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={subjectDistributionData} margin={{ top: 10, right: 5, left: -25, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                  <XAxis dataKey="name" stroke="var(--text-light)" fontSize={10} tickLine={false} axisLine={false} />
                  <YAxis stroke="var(--text-light)" fontSize={11} tickLine={false} axisLine={false} allowDecimals={false} />
                  <RechartsTooltip
                    contentStyle={{
                      backgroundColor: 'var(--card)',
                      borderColor: 'var(--border)',
                      borderRadius: 'var(--radius-md)',
                      fontSize: '12px',
                      color: 'var(--text-primary)'
                    }}
                  />
                  <Bar dataKey="count" fill="var(--primary)" radius={[4, 4, 0, 0]} name="Proxies" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Chart 4 — Net Cumulative Balance Trend */}
        <div className="chart-card">
          <div className="chart-header">
            <h3 className="chart-title">Net Cumulative Balance Trend</h3>
            <p className="chart-subtitle">Chronological ledger velocity and net running balance</p>
          </div>
          {cumulativeBalanceData.length === 0 ? renderChartEmptyState() : (
            <div style={{ width: '100%', height: 260 }}>
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={cumulativeBalanceData} margin={{ top: 10, right: 5, left: -25, bottom: 5 }}>
                  <defs>
                    <linearGradient id="analyticsColorBalance" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="var(--primary)" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="var(--primary)" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                  <XAxis
                    dataKey="date"
                    stroke="var(--text-light)"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={formatDisplayDate}
                  />
                  <YAxis stroke="var(--text-light)" fontSize={11} tickLine={false} axisLine={false} allowDecimals={false} />
                  <RechartsTooltip
                    contentStyle={{
                      backgroundColor: 'var(--card)',
                      borderColor: 'var(--border)',
                      borderRadius: 'var(--radius-md)',
                      fontSize: '12px',
                      color: 'var(--text-primary)'
                    }}
                    labelFormatter={(label) => typeof label === 'string' ? formatDisplayDate(label) : String(label || '')}
                    formatter={(value: any) => [value > 0 ? `+${value}` : String(value), 'Running Balance']}
                  />
                  <ReferenceLine y={0} stroke="var(--text-light)" strokeDasharray="3 3" />
                  <Area type="monotone" dataKey="balance" stroke="var(--primary)" fillOpacity={1} fill="url(#analyticsColorBalance)" name="Running Balance" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

      </div>

      {/* PROXY ACTIVITY HEATMAP */}
      <div className="heatmap-card">
        <div style={{ marginBottom: '16px' }}>
          <h3 style={{ fontSize: '16px', fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>Proxy Activity Heatmap</h3>
          <p style={{ fontSize: '12px', color: 'var(--text-secondary)', margin: '4px 0 0 0' }}>Daily frequency of classroom attendance proxies over the past 365 days</p>
        </div>

        <div className="heatmap-scroll-container">
          {/* Month headers aligned perfectly with 17px cell width (14px + 3px gap) */}
          <div style={{ display: 'flex', gap: '3px', marginBottom: '6px', paddingLeft: '27px' }}>
            {weeks.map((_, idx) => (
              <div key={idx} style={{ width: '14px', fontSize: '9px', fontWeight: 700, color: 'var(--text-light)', textAlign: 'left', whiteSpace: 'nowrap' }}>
                {monthLabels[idx] || ''}
              </div>
            ))}
          </div>

          <div style={{ display: 'flex', gap: '3px' }}>
            {/* Day labels Mon, Wed, Fri on the left, matching height perfectly */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '3px', width: '24px', flexShrink: 0, paddingRight: '6px' }}>
              {dayLabels.map((label, idx) => (
                <div key={idx} style={{ height: '14px', display: 'flex', alignItems: 'center', justifyContent: 'flex-end', fontSize: '9px', color: 'var(--text-light)', fontWeight: 700 }}>
                  {label}
                </div>
              ))}
            </div>

            {/* Heatmap calendar grid */}
            <div className="heatmap-grid">
              {weeks.map((week, weekIdx) => (
                <div key={weekIdx} className="heatmap-column">
                  {week.map(day => {
                    let bgColor = 'var(--border)';
                    if (day.count === 1) bgColor = 'rgba(108, 92, 231, 0.25)';
                    else if (day.count === 2) bgColor = 'rgba(108, 92, 231, 0.55)';
                    else if (day.count >= 3) bgColor = 'var(--primary)';

                    return (
                      <div
                        key={day.dateStr}
                        className="heatmap-cell"
                        style={{ backgroundColor: bgColor }}
                        title={`${day.count} ${day.count === 1 ? 'proxy' : 'proxies'} on ${formatDisplayDate(day.dateStr)}`}
                      />
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Heatmap Legend */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '6px', fontSize: '11px', color: 'var(--text-secondary)', marginTop: '14px', fontWeight: 600 }}>
          <span>Less</span>
          <div style={{ width: '12px', height: '12px', borderRadius: '2px', backgroundColor: 'var(--border)' }} />
          <div style={{ width: '12px', height: '12px', borderRadius: '2px', backgroundColor: 'rgba(108, 92, 231, 0.25)' }} />
          <div style={{ width: '12px', height: '12px', borderRadius: '2px', backgroundColor: 'rgba(108, 92, 231, 0.55)' }} />
          <div style={{ width: '12px', height: '12px', borderRadius: '2px', backgroundColor: 'var(--primary)' }} />
          <span>More</span>
        </div>
      </div>

      {/* FRIEND BREAKDOWN TABLE */}
      <div className="card" style={{ padding: '24px', marginBottom: '24px' }}>
        <div style={{ marginBottom: '16px' }}>
          <h3 style={{ fontSize: '16px', fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>Friend Breakdown</h3>
          <p style={{ fontSize: '12px', color: 'var(--text-secondary)', margin: '4px 0 0 0' }}>Detailed directory stats, balances, and reliability standings sheet</p>
        </div>

        {friends.length === 0 ? (
          <EmptyState
            title="No friends in directory"
            description="Add classmates to see standing sheets and ledger standings."
            icon={<Users size={36} />}
          />
        ) : (
          <div className="table-container" style={{ overflowX: 'auto', width: '100%' }}>
            <table className="custom-table">
              <thead>
                <tr>
                  <th onClick={() => handleSort('name')} className="sortable-header">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span>Friend</span>
                      <span className="sort-indicator"><ArrowUpDown size={12} /></span>
                    </div>
                  </th>
                  <th onClick={() => handleSort('given')} className="sortable-header">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span>Given</span>
                      <span className="sort-indicator"><ArrowUpDown size={12} /></span>
                    </div>
                  </th>
                  <th onClick={() => handleSort('received')} className="sortable-header">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span>Received</span>
                      <span className="sort-indicator"><ArrowUpDown size={12} /></span>
                    </div>
                  </th>
                  <th onClick={() => handleSort('balance')} className="sortable-header">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span>Balance</span>
                      <span className="sort-indicator"><ArrowUpDown size={12} /></span>
                    </div>
                  </th>
                  <th onClick={() => handleSort('reliability')} className="sortable-header">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span>Reliability %</span>
                      <span className="sort-indicator"><ArrowUpDown size={12} /></span>
                    </div>
                  </th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {friendBreakdownRows.map(row => (
                  <tr key={row.id}>
                    {/* Friend */}
                    <td style={{ verticalAlign: 'middle' }}>
                      <div
                        style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer' }}
                        onClick={() => navigate(`/friends/${row.id}`)}
                      >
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
                          flexShrink: 0
                        }}>
                          {getInitials(row.name)}
                        </div>
                        <span style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-primary)' }}>
                          {row.name}
                        </span>
                      </div>
                    </td>

                    {/* Given */}
                    <td style={{ fontSize: '14px', fontWeight: 600 }}>{row.given}</td>

                    {/* Received */}
                    <td style={{ fontSize: '14px', fontWeight: 600 }}>{row.received}</td>

                    {/* Balance */}
                    <td>
                      <span
                        style={{
                          fontSize: '14px',
                          fontWeight: 700,
                          color: row.balance > 0 ? 'var(--success)' : row.balance < 0 ? 'var(--danger)' : 'var(--text-secondary)'
                        }}
                      >
                        {row.balance > 0 ? `+${row.balance}` : row.balance}
                      </span>
                    </td>

                    {/* Reliability % with mini progress bar */}
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span style={{ fontSize: '13px', fontWeight: 700, width: '32px' }}>{row.reliability}%</span>
                        <div style={{ width: '60px', height: '4px', backgroundColor: 'var(--border)', borderRadius: 'var(--radius-full)', overflow: 'hidden', flexShrink: 0 }}>
                          <div style={{
                            width: `${row.reliability}%`,
                            height: '100%',
                            backgroundColor: row.reliability >= 60 ? 'var(--success)' : row.reliability >= 35 ? 'var(--warning)' : 'var(--danger)'
                          }} />
                        </div>
                      </div>
                    </td>

                    {/* Status badge */}
                    <td>
                      <span className={`badge badge-${row.statusVariant}`} style={{ fontSize: '10px', padding: '2px 6px' }}>
                        {row.statusText}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

    </div>
  );
};

export default AnalyticsPage;
