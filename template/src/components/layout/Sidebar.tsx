import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { 
  LayoutDashboard, 
  Users, 
  BookOpen, 
  Layers, 
  PlusCircle, 
  ClipboardList, 
  History, 
  BarChart2, 
  Settings, 
  Archive,
  LogOut,
  Layers as LayersIcon
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ isOpen, onClose }) => {
  const { user, logOut } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    if (confirm('Are you sure you want to log out?')) {
      try {
        await logOut();
        navigate('/login');
      } catch (error) {
        console.error('Failed to log out:', error);
      }
    }
  };

  // Get user initials for avatar fallback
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

  const navItems = [
    { name: 'Dashboard', path: '/dashboard', icon: LayoutDashboard },
    { name: 'Friends', path: '/friends', icon: Users },
    { name: 'Subjects', path: '/subjects', icon: BookOpen },
    { name: 'Semesters', path: '/semesters', icon: Layers },
    { name: 'Add Proxy', path: '/add-proxy', icon: PlusCircle },
    { name: 'Bulk Entry', path: '/bulk-entry', icon: ClipboardList },
    { name: 'History', path: '/history', icon: History },
    { name: 'Analytics', path: '/analytics', icon: BarChart2 },
    { name: 'Settings', path: '/settings', icon: Settings },
    { name: 'Archive', path: '/archive', icon: Archive },
  ];

  return (
    <aside className={`sidebar-container ${isOpen ? 'open' : ''}`}>
      {/* Self-contained Sidebar CSS */}
      <style>{`
        .sidebar-container {
          position: fixed;
          top: 0;
          left: 0;
          bottom: 0;
          width: var(--sidebar-width);
          background-color: var(--sidebar);
          border-right: 1px solid var(--border);
          z-index: 100;
          display: flex;
          flex-direction: column;
          transition: var(--transition-normal);
          box-sizing: border-box;
        }

        /* Logo Header */
        .sidebar-logo-section {
          padding: 24px;
          display: flex;
          flex-direction: row;
          align-items: center;
          gap: 12px;
          border-bottom: 1px solid var(--border);
          box-sizing: border-box;
        }

        .sidebar-logo-icon {
          width: 36px;
          height: 36px;
          border-radius: 10px;
          background: linear-gradient(135deg, #6C5CE7, #8C7CFF);
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }

        .sidebar-logo-details {
          display: flex;
          flex-direction: column;
        }

        .sidebar-logo-text {
          font-size: 20px;
          font-weight: 700;
          background: linear-gradient(135deg, #6C5CE7, #8C7CFF);
          -webkit-background-clip: text;
          -webkit-text-fill-color: transparent;
          color: transparent;
          line-height: 1.2;
        }

        .sidebar-logo-sub {
          font-size: 11px;
          font-weight: 500;
          color: var(--text-secondary);
        }

        /* Navigation List */
        .sidebar-nav-section {
          flex: 1;
          padding: 16px;
          overflow-y: auto;
          display: flex;
          flex-direction: column;
          gap: 6px;
          box-sizing: border-box;
        }

        .sidebar-nav-item {
          display: flex;
          align-items: center;
          gap: 12px;
          padding: 10px 14px;
          border-radius: var(--radius-md);
          font-size: 14px;
          font-weight: 500;
          color: var(--text-secondary);
          text-decoration: none;
          transition: var(--transition-fast);
          box-sizing: border-box;
        }

        .sidebar-nav-item:hover {
          background-color: var(--primary-light);
          color: var(--primary);
        }

        .sidebar-nav-item.active-nav {
          background-color: var(--primary);
          color: #ffffff;
          font-weight: 600;
          box-shadow: 0 4px 12px rgba(108, 92, 231, 0.3);
        }

        .sidebar-nav-item-icon {
          width: 18px;
          height: 18px;
          flex-shrink: 0;
        }

        /* User Profile Footer */
        .sidebar-footer-section {
          padding: 16px;
          border-top: 1px solid var(--border);
          display: flex;
          flex-direction: column;
          gap: 16px;
          box-sizing: border-box;
        }

        .sidebar-user-card {
          display: flex;
          align-items: center;
          gap: 12px;
        }

        .sidebar-user-avatar {
          width: 36px;
          height: 36px;
          border-radius: 50%;
          object-fit: cover;
          flex-shrink: 0;
          border: 1px solid var(--border);
        }

        .sidebar-avatar-fallback {
          width: 36px;
          height: 36px;
          border-radius: 50%;
          background-color: var(--primary-light);
          color: var(--primary);
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 13px;
          font-weight: 700;
          flex-shrink: 0;
          border: 1px solid var(--border);
        }

        .sidebar-user-info {
          display: flex;
          flex-direction: column;
          min-width: 0;
        }

        .sidebar-user-name {
          font-size: 14px;
          font-weight: 600;
          color: var(--text-primary);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .sidebar-user-label {
          font-size: 11px;
          color: var(--text-secondary);
          font-weight: 500;
        }

        .sidebar-logout-btn {
          width: 100%;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
        }

        /* Mobile overrides */
        @media (max-width: 768px) {
          .sidebar-container {
            transform: translateX(-100%);
          }
          .sidebar-container.open {
            transform: translateX(0);
            box-shadow: var(--shadow-lg);
          }
        }
      `}</style>

      {/* Brand Header */}
      <div className="sidebar-logo-section">
        <div className="sidebar-logo-icon">
          <LayersIcon size={20} color="#ffffff" />
        </div>
        <div className="sidebar-logo-details">
          <span className="sidebar-logo-text">ProxyLedger</span>
          <span className="sidebar-logo-sub">Student Accountability</span>
        </div>
      </div>

      {/* Nav Section */}
      <nav className="sidebar-nav-section">
        {navItems.map((item) => {
          const IconComponent = item.icon;
          return (
            <NavLink
              key={item.name}
              to={item.path}
              className={({ isActive }) => 
                `sidebar-nav-item ${isActive ? 'active-nav' : ''}`
              }
              onClick={onClose}
            >
              <IconComponent className="sidebar-nav-item-icon" />
              <span>{item.name}</span>
            </NavLink>
          );
        })}
      </nav>

      {/* Profile Section Footer */}
      {user && (
        <div className="sidebar-footer-section">
          <div className="sidebar-user-card">
            {user.photoURL ? (
              <img 
                src={user.photoURL} 
                alt={user.displayName || 'User'} 
                className="sidebar-user-avatar"
              />
            ) : (
              <div className="sidebar-avatar-fallback">
                {getInitials(user.displayName || user.email || 'Proxy Owner')}
              </div>
            )}
            <div className="sidebar-user-info">
              <span className="sidebar-user-name">
                {user.displayName || 'Proxy Owner'}
              </span>
              <span className="sidebar-user-label">Student</span>
            </div>
          </div>

          <button 
            className="btn btn-outline btn-sm sidebar-logout-btn"
            onClick={handleLogout}
          >
            <LogOut size={14} />
            <span>Log Out</span>
          </button>
        </div>
      )}
    </aside>
  );
};

export default Sidebar;
