import React, { useState, useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { Menu, Search, Bell } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useNotifications } from '../../hooks/useNotifications';
import { markNotificationRead } from '../../lib/firestore';

interface TopbarProps {
  onMenuClick: () => void;
}

export const Topbar: React.FC<TopbarProps> = ({ onMenuClick }) => {
  const { user } = useAuth();
  const uid = user?.uid || '';
  
  const { notifications, unreadCount } = useNotifications(uid);
  const location = useLocation();

  const [showNotifications, setShowNotifications] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Derive current page title from path
  const getPageTitle = () => {
    const path = location.pathname;
    if (path === '/' || path === '/dashboard') return 'Dashboard';
    if (path === '/friends') return 'Friends';
    if (path.startsWith('/friends/')) return 'Friend Profile';
    if (path === '/subjects') return 'Subjects';
    if (path === '/semesters') return 'Semesters';
    if (path.startsWith('/semesters/')) return 'Semester Detail';
    if (path === '/add-proxy') return 'Add Proxy';
    if (path === '/bulk-entry') return 'Bulk Entry';
    if (path === '/history') return 'History';
    if (path === '/analytics') return 'Analytics';
    if (path === '/settings') return 'Settings';
    if (path === '/archive') return 'Archive';
    return 'ProxyLedger';
  };

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setShowNotifications(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Mark a single notification as read
  const handleMarkRead = async (id: string) => {
    if (!uid) return;
    try {
      await markNotificationRead(uid, id);
    } catch (error) {
      console.error('Failed to mark notification as read:', error);
    }
  };

  // Mark all unread notifications as read
  const handleMarkAllRead = async () => {
    if (!uid || notifications.length === 0) return;
    const unread = notifications.filter(n => !n.read);
    const promises = unread.map(n => markNotificationRead(uid, n.id));
    try {
      await Promise.all(promises);
    } catch (error) {
      console.error('Failed to mark all notifications as read:', error);
    }
  };

  // Get initials for user avatar fallback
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

  return (
    <header className="topbar-container">
      {/* Self-contained Topbar CSS */}
      <style>{`
        .topbar-container {
          height: var(--topbar-height);
          background-color: var(--sidebar);
          border-bottom: 1px solid var(--border);
          padding: 0 32px;
          display: flex;
          flex-direction: row;
          align-items: center;
          justify-content: space-between;
          z-index: 50;
          position: sticky;
          top: 0;
          box-sizing: border-box;
        }

        .topbar-left {
          display: flex;
          align-items: center;
          gap: 16px;
        }

        .topbar-hamburger {
          display: none;
          background: none;
          border: none;
          color: var(--text-primary);
          cursor: pointer;
          padding: 4px;
          border-radius: var(--radius-sm);
          align-items: center;
          justify-content: center;
          box-sizing: border-box;
        }

        .topbar-hamburger:hover {
          background-color: var(--background);
        }

        .topbar-title {
          font-size: 18px;
          font-weight: 700;
          color: var(--text-primary);
          margin: 0;
          letter-spacing: -0.02em;
        }

        .topbar-right {
          display: flex;
          align-items: center;
          gap: 16px;
        }

        /* Search input styling */
        .topbar-search-wrapper {
          position: relative;
          width: 280px;
          box-sizing: border-box;
        }

        .topbar-search-icon {
          position: absolute;
          left: 12px;
          top: 50%;
          transform: translateY(-50%);
          color: var(--text-secondary);
          pointer-events: none;
        }

        .topbar-search-input {
          width: 100%;
          padding: 8px 14px 8px 36px;
          border-radius: var(--radius-full);
          border: 1px solid var(--border);
          background-color: var(--background);
          color: var(--text-primary);
          font-size: 13px;
          outline: none;
          transition: var(--transition-fast);
          box-sizing: border-box;
        }

        .topbar-search-input:focus {
          border-color: var(--primary);
          box-shadow: 0 0 0 3px var(--primary-light);
        }

        /* Bell action */
        .topbar-bell-btn {
          width: 40px;
          height: 40px;
          border-radius: 50%;
          background: transparent;
          border: 1px solid var(--border);
          color: var(--text-primary);
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          position: relative;
          transition: var(--transition-fast);
          box-sizing: border-box;
        }

        .topbar-bell-btn:hover {
          background-color: var(--background);
          border-color: var(--text-light);
        }

        .topbar-bell-dot {
          position: absolute;
          top: 8px;
          right: 8px;
          width: 8px;
          height: 8px;
          border-radius: 50%;
          background-color: var(--danger, #EF4444);
          border: 2px solid var(--sidebar);
        }

        /* Notification Dropdown */
        .topbar-notif-dropdown {
          position: absolute;
          top: 56px;
          right: 0;
          width: 320px;
          background-color: var(--card);
          border: 1px solid var(--border);
          border-radius: var(--radius-lg);
          box-shadow: var(--shadow-lg);
          z-index: 200;
          padding: 16px;
          display: flex;
          flex-direction: column;
          box-sizing: border-box;
        }

        .topbar-notif-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 12px;
        }

        .topbar-notif-title {
          font-size: 14px;
          font-weight: 700;
          color: var(--text-primary);
        }

        .topbar-notif-mark-read {
          background: none;
          border: none;
          color: var(--primary);
          font-size: 12px;
          font-weight: 600;
          cursor: pointer;
          padding: 0;
        }

        .topbar-notif-mark-read:hover {
          text-decoration: underline;
        }

        .topbar-notif-list {
          max-height: 320px;
          overflow-y: auto;
          display: flex;
          flex-direction: column;
          gap: 8px;
          box-sizing: border-box;
        }

        .topbar-notif-item {
          padding: 10px 12px;
          border-radius: var(--radius-sm);
          background-color: var(--background);
          border: 1px solid var(--border);
          cursor: pointer;
          transition: var(--transition-fast);
          display: flex;
          flex-direction: column;
          gap: 4px;
          box-sizing: border-box;
        }

        .topbar-notif-item:hover {
          border-color: var(--primary);
          background-color: var(--primary-light);
        }

        .topbar-notif-item-text {
          font-size: 13px;
          color: var(--text-primary);
        }

        .topbar-notif-item-time {
          font-size: 11px;
          color: var(--text-secondary);
        }

        .topbar-notif-empty {
          padding: 24px;
          text-align: center;
          font-size: 13px;
          color: var(--text-secondary);
        }

        /* Avatar styling */
        .topbar-user-avatar {
          width: 40px;
          height: 40px;
          border-radius: 50%;
          object-fit: cover;
          border: 2px solid var(--border);
          flex-shrink: 0;
          box-sizing: border-box;
        }

        .topbar-avatar-fallback {
          width: 40px;
          height: 40px;
          border-radius: 50%;
          background-color: var(--primary-light);
          color: var(--primary);
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 14px;
          font-weight: 700;
          border: 2px solid var(--border);
          flex-shrink: 0;
          box-sizing: border-box;
        }

        /* Responsive overrides */
        @media (max-width: 768px) {
          .topbar-container {
            padding: 0 16px;
          }
          .topbar-hamburger {
            display: flex;
          }
          .topbar-search-wrapper {
            display: none;
          }
        }
      `}</style>

      {/* Left Title Area */}
      <div className="topbar-left">
        <button 
          className="topbar-hamburger" 
          onClick={onMenuClick}
          aria-label="Toggle Navigation Menu"
        >
          <Menu size={20} />
        </button>
        <h1 className="topbar-title">{getPageTitle()}</h1>
      </div>

      {/* Right Action Area */}
      <div className="topbar-right">
        {/* Search Bar - hidden on mobile */}
        <div className="topbar-search-wrapper">
          <Search size={16} className="topbar-search-icon" />
          <input 
            type="text" 
            placeholder="Search..." 
            className="topbar-search-input" 
          />
        </div>

        {/* Notifications Icon and Dropdown */}
        <div className="notification-wrapper" style={{ position: 'relative' }}>
          <button 
            className="topbar-bell-btn"
            onClick={() => setShowNotifications(!showNotifications)}
            aria-label="Notifications Panel"
          >
            <Bell size={18} />
            {unreadCount > 0 && <span className="topbar-bell-dot" />}
          </button>

          {showNotifications && (
            <div className="topbar-notif-dropdown" ref={dropdownRef}>
              <div className="topbar-notif-header">
                <span className="topbar-notif-title">Notifications</span>
                {unreadCount > 0 && (
                  <button 
                    className="topbar-notif-mark-read"
                    onClick={handleMarkAllRead}
                  >
                    Mark all read
                  </button>
                )}
              </div>

              <div className="topbar-notif-list">
                {notifications.length === 0 ? (
                  <div className="topbar-notif-empty">No notifications</div>
                ) : (
                  notifications.map((n) => (
                    <div 
                      key={n.id}
                      className="topbar-notif-item"
                      style={{ opacity: n.read ? 0.6 : 1 }}
                      onClick={() => handleMarkRead(n.id)}
                    >
                      <span 
                        className="topbar-notif-item-text"
                        style={{ fontWeight: n.read ? 400 : 600 }}
                      >
                        {n.text}
                      </span>
                      <span className="topbar-notif-item-time">{n.time}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* Profile Avatar circle */}
        {user && (
          <div>
            {user.photoURL ? (
              <img 
                src={user.photoURL} 
                alt={user.displayName || 'User Profile'} 
                className="topbar-user-avatar"
              />
            ) : (
              <div className="topbar-avatar-fallback">
                {getInitials(user.displayName || user.email || 'Proxy Owner')}
              </div>
            )}
          </div>
        )}
      </div>
    </header>
  );
};

export default Topbar;
