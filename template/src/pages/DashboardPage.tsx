import React, { useMemo, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { 
  ArrowUpRight, 
  ArrowDownLeft, 
  Users, 
  Sparkles, 
  TrendingUp, 
  TrendingDown, 
  PlusCircle,
  Calendar,
  Edit2,
  Trash2,
  BarChart2
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useFriends } from '../hooks/useFriends';
import { useTransactions } from '../hooks/useTransactions';
import { useSemesters } from '../hooks/useSemesters';
import { useSubjects } from '../hooks/useSubjects';
import { StatCard } from '../components/ui/StatCard';
import { FriendCard } from '../components/ui/FriendCard';
import { MonthlyActivityChart } from '../components/charts/MonthlyActivityChart';
import { GivenReceivedTrendChart } from '../components/charts/GivenReceivedTrendChart';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { formatDate, computeFriendStats } from '../lib/utils';

export const DashboardPage: React.FC = () => {
  const { user } = useAuth();
  const uid = user?.uid || '';
  const navigate = useNavigate();

  // Load V2 Real-time Hooks
  const { friends } = useFriends(uid);
  const { allTransactions, deleteTransaction } = useTransactions(uid);
  const { semesters } = useSemesters(uid);
  const { subjects } = useSubjects(uid);

  const [txToDelete, setTxToDelete] = useState<string | null>(null);

  // --- 1. CALCULATE TOP METRICS ---
  const metrics = useMemo(() => {
    const totalGiven = allTransactions.filter(t => t.type === 'Given').length;
    const totalReceived = allTransactions.filter(t => t.type === 'Received').length;
    const netBalance = totalGiven - totalReceived;
    const friendsCount = friends.length;

    const now = new Date();
    const currentMonthStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const givenThisMonth = allTransactions.filter(t => t.type === 'Given' && t.date.startsWith(currentMonthStr)).length;
    const receivedThisMonth = allTransactions.filter(t => t.type === 'Received' && t.date.startsWith(currentMonthStr)).length;

    return {
      totalGiven,
      givenThisMonth,
      totalReceived,
      receivedThisMonth,
      netBalance,
      friendsCount
    };
  }, [friends, allTransactions]);

  // --- 2. PREPARE RECHARTS ACTIVITY DATA (Last 6 Months) ---
  const chartData = useMemo(() => {
    if (allTransactions.length === 0) return []; // Return empty array to trigger chart empty states
    
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const last6Months: { label: string; key: string }[] = [];
    
    const d = new Date();
    for (let i = 5; i >= 0; i--) {
      const targetDate = new Date(d.getFullYear(), d.getMonth() - i, 1);
      const yearShort = targetDate.getFullYear().toString().substring(2);
      const monthLabel = months[targetDate.getMonth()];
      const monthKey = `${targetDate.getFullYear()}-${String(targetDate.getMonth() + 1).padStart(2, '0')}`;
      
      last6Months.push({
        label: `${monthLabel} '${yearShort}`,
        key: monthKey
      });
    }

    const aggregated = last6Months.map(m => {
      const given = allTransactions
        .filter(t => t.type === 'Given' && t.date.startsWith(m.key))
        .length;

      const received = allTransactions
        .filter(t => t.type === 'Received' && t.date.startsWith(m.key))
        .length;

      return {
        label: m.label,
        given,
        received
      };
    });

    return aggregated;
  }, [allTransactions]);

  // --- 3. TOP ACTIVE FRIENDS (Show top 6 by activity) ---
  const topFriends = useMemo(() => {
    const friendsWithStats = friends.map(f => {
      const stats = computeFriendStats(f.id, allTransactions);
      return {
        ...f,
        ...stats, // given, received, balance, reliability
        activity: stats.given + stats.received
      };
    });
    
    return friendsWithStats
      .sort((a, b) => b.activity - a.activity)
      .slice(0, 6);
  }, [friends, allTransactions]);

  // --- 4. RECENT 10 TRANSACTIONS ---
  const recentTransactions = useMemo(() => {
    return [...allTransactions]
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 10);
  }, [allTransactions]);

  // Delete transaction action
  const handleDeleteTx = async () => {
    if (txToDelete) {
      try {
        await deleteTransaction(txToDelete);
      } catch (error) {
        console.error('Failed to delete transaction:', error);
      } finally {
        setTxToDelete(null);
      }
    }
  };

  return (
    <div className="dashboard-container page-enter" style={{ boxSizing: 'border-box' }}>
      <style>{`
        .text-success {
          color: var(--success) !important;
        }
        .text-danger {
          color: var(--danger) !important;
        }
      `}</style>

      {/* 1. Hero Banner */}
      <div className="dashboard-hero-banner">
        <div className="hero-radial-glow"></div>
        <div className="hero-content">
          <h1 className="hero-title">Track Every Proxy. Keep Every Friendship Accountable.</h1>
          <p className="hero-desc">
            Record class proxies, manage balances with classmates, and keep track of subject-wise attendance logs in a unified personal dashboard.
          </p>
          <div className="hero-buttons">
            <Link to="/add-proxy" className="btn btn-primary">
              <PlusCircle size={16} />
              <span>Record Proxy</span>
            </Link>
            <Link to="/analytics" className="btn btn-secondary">
              <Sparkles size={16} />
              <span>View Analytics</span>
            </Link>
          </div>
        </div>
      </div>

      {/* 2. Stats Grid - Exactly 4 Columns */}
      <div className="stats-grid" style={{ marginTop: '30px' }}>
        {/* Proxies Given */}
        <StatCard 
          label="Proxies Given"
          value={metrics.totalGiven}
          subtext={`${metrics.givenThisMonth} this month`}
          icon={<ArrowUpRight size={16} style={{ color: 'var(--success)' }} />}
          iconBgLetter="G"
        />
        {/* Proxies Received */}
        <StatCard 
          label="Proxies Received"
          value={metrics.totalReceived}
          subtext={`${metrics.receivedThisMonth} this month`}
          icon={<ArrowDownLeft size={16} style={{ color: 'var(--info)' }} />}
          iconBgLetter="R"
        />
        {/* Net Balance */}
        <StatCard 
          label="Net Balance"
          value={metrics.netBalance > 0 ? `+${metrics.netBalance}` : metrics.netBalance}
          subtext={
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
              {metrics.netBalance >= 0 ? (
                <TrendingUp size={12} style={{ color: 'var(--success)' }} />
              ) : (
                <TrendingDown size={12} style={{ color: 'var(--danger)' }} />
              )}
              <span style={{ color: metrics.netBalance >= 0 ? 'var(--success)' : 'var(--danger)' }}>
                {metrics.netBalance >= 0 ? 'In Credit' : 'In Debt'}
              </span>
            </span>
          }
          icon={metrics.netBalance >= 0 
            ? <TrendingUp size={16} style={{ color: 'var(--success)' }} />
            : <TrendingDown size={16} style={{ color: 'var(--danger)' }} />
          }
          iconBgLetter="B"
          valueClass={metrics.netBalance > 0 ? 'text-success' : metrics.netBalance < 0 ? 'text-danger' : ''}
        />
        {/* Friends Count */}
        <StatCard 
          label="Total Classmates"
          value={metrics.friendsCount}
          subtext={`${friends.filter(f => (f.balance || 0) !== 0).length} active balances`}
          icon={<Users size={16} style={{ color: 'var(--primary)' }} />}
          iconBgLetter="F"
        />
      </div>

      {/* 3. Charts Grid - 3fr 2fr columns */}
      <div className="dashboard-charts-layout" style={{ marginTop: '30px' }}>
        <div className="card dashboard-chart-card main-bar">
          <h3 className="card-title">Monthly Proxy Activity</h3>
          <MonthlyActivityChart data={chartData} height={280} />
        </div>
        
        <div className="card dashboard-chart-card side-line">
          <h3 className="card-title">Given vs Received Trend</h3>
          <GivenReceivedTrendChart data={chartData} height={280} />
        </div>
      </div>

      {/* 4. Friends Overview Section */}
      <div style={{ marginTop: '40px' }}>
        <div className="card-header-flex" style={{ padding: '0 0 16px 0', borderBottom: 'none' }}>
          <h2 style={{ fontSize: '18px', fontWeight: 700 }}>Classmate Accountabilities</h2>
          <Link to="/friends" className="btn btn-outline btn-sm">
            <span>View All Classmates</span>
            <ArrowUpRight size={12} />
          </Link>
        </div>
        
        {topFriends.length === 0 ? (
          <div className="card flex-center" style={{ padding: '40px', color: 'var(--text-secondary)', textAlign: 'center' }}>
            No classmate directories added yet.
          </div>
        ) : (
          <div className="friends-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '20px' }}>
            {topFriends.map(friend => (
              <FriendCard 
                key={friend.id}
                friend={friend}
                onEdit={() => navigate(`/friends`)}
                onDelete={() => navigate(`/friends`)}
              />
            ))}
          </div>
        )}
      </div>

      {/* 5. Recent Transactions Table */}
      <div className="card table-card" style={{ marginTop: '40px' }}>
        <div className="card-header-flex">
          <h3 className="card-title" style={{ margin: 0 }}>Recent Attendance Logs</h3>
          <Link to="/history" className="btn btn-outline btn-sm">
            <span>View Full Ledger</span>
          </Link>
        </div>
        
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
              {recentTransactions.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', padding: '32px', color: 'var(--text-secondary)' }}>
                    No transactions recorded yet.
                  </td>
                </tr>
              ) : (
                recentTransactions.map(t => (
                  <tr key={t.id}>
                    <td>{formatDate(t.date)}</td>
                    <td>
                      <span style={{ fontWeight: 600 }}>{t.friendName}</span>
                    </td>
                    <td>{t.subjectName}</td>
                    <td>
                      <span style={{ fontSize: '12px', fontWeight: 500, color: 'var(--text-secondary)' }}>
                        {semesters.find(s => s.id === t.semesterId)?.name || 'Term'}
                      </span>
                    </td>
                    <td>
                      <span className={`badge ${t.type === 'Given' ? 'badge-primary' : 'badge-info'}`}>
                        {t.type}
                      </span>
                    </td>
                    <td>
                      <span style={{ fontSize: '13px', color: 'var(--text-secondary)', fontStyle: t.notes ? 'normal' : 'italic' }}>
                        {t.notes || 'No comments'}
                      </span>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                        <button 
                          className="btn btn-outline btn-sm btn-icon"
                          onClick={() => navigate(`/history?editTxId=${t.id}`)}
                          title="Edit Record"
                          style={{ padding: '6px' }}
                        >
                          <Edit2 size={12} />
                        </button>
                        <button 
                          className="btn btn-outline btn-sm btn-icon"
                          onClick={() => setTxToDelete(t.id)}
                          title="Delete Record"
                          style={{ padding: '6px', color: 'var(--danger)', borderColor: 'rgba(239,68,68,0.2)' }}
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Delete Confirmation Dialog */}
      <ConfirmModal 
        isOpen={!!txToDelete}
        onClose={() => setTxToDelete(null)}
        onConfirm={handleDeleteTx}
        title="Delete Attendance Record?"
        message="Are you sure you want to permanently delete this proxy record? The balances and reliability indicators of the associated classmate will be recalculated."
        isDanger={true}
      />
    </div>
  );
};

export default DashboardPage;
