import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  LogOut, 
  Globe, 
  Settings as SettingsIcon,
  Bell,
  Moon,
  Sun,
  ShieldAlert,
  Download,
  Trash2,
  Info
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useFriends } from '../hooks/useFriends';
import { useTransactions } from '../hooks/useTransactions';
import { useSemesters } from '../hooks/useSemesters';
import { useSubjects } from '../hooks/useSubjects';
import { useAppSettings } from '../hooks/useAppSettings';
import { useToast } from '../hooks/useToast';
import { updateProfile, deleteAllTransactions } from '../lib/firestore';

// --- INLINE CONFIRM MODAL COMPONENT ---
interface ConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  message: string;
}

const ConfirmModal: React.FC<ConfirmModalProps> = ({ isOpen, onClose, onConfirm, title, message }) => {
  if (!isOpen) return null;

  return (
    <div style={{
      position: 'fixed',
      inset: 0,
      backgroundColor: 'rgba(0, 0, 0, 0.4)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 1000,
      backdropFilter: 'blur(4px)',
      animation: 'fadeIn 0.2s cubic-bezier(0.4, 0, 0.2, 1)'
    }}>
      {/* CSS Animation keyframes inline styles */}
      <style>{`
        @keyframes fadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes scaleIn {
          from { transform: scale(0.95); opacity: 0; }
          to { transform: scale(1); opacity: 1; }
        }
      `}</style>
      <div className="card" style={{
        width: '90%',
        maxWidth: '440px',
        padding: '24px',
        display: 'flex',
        flexDirection: 'column',
        gap: '16px',
        boxShadow: 'var(--shadow-lg)',
        animation: 'scaleIn 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
        boxSizing: 'border-box'
      }}>
        <h3 style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>
          {title}
        </h3>
        <p style={{ fontSize: '14px', color: 'var(--text-secondary)', lineHeight: 1.5, margin: 0 }}>
          {message}
        </p>
        <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end', marginTop: '8px' }}>
          <button className="btn btn-outline" onClick={onClose}>
            Cancel
          </button>
          <button className="btn btn-danger" onClick={() => { onConfirm(); onClose(); }}>
            Confirm
          </button>
        </div>
      </div>
    </div>
  );
};

export const SettingsPage: React.FC = () => {
  const { user, logOut } = useAuth();
  const uid = user?.uid || '';
  const navigate = useNavigate();
  const { showToast } = useToast();

  // Load V2 Hooks to pull current state for Export JSON
  const { friends } = useFriends(uid);
  const { allTransactions: transactions } = useTransactions(uid);
  const { semesters } = useSemesters(uid);
  const { subjects } = useSubjects(uid);

  // Listen to profile settings
  const { profile } = useAppSettings(uid);

  // Form local state for displayName override
  const [nameInput, setNameInput] = useState('');

  // Sync override name state once profile is loaded
  useEffect(() => {
    if (profile?.name) {
      setNameInput(profile.name);
    }
  }, [profile?.name]);

  // Modal open/close states
  const [isClearOpen, setIsClearOpen] = useState(false);
  const [isSignOutOpen, setIsSignOutOpen] = useState(false);

  // --- HANDLERS ---
  
  // 1. Save Display Name Override
  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = nameInput.trim();
    if (!trimmed) return;

    try {
      await updateProfile(uid, { name: trimmed });
      showToast("Name updated");
    } catch (err) {
      showToast("Failed to update name");
    }
  };

  // 2. Toggle Dark Mode
  const handleToggleDarkMode = async () => {
    if (!profile) return;
    const nextMode = !profile.darkMode;
    
    // Apply visual class immediately for premium responsiveness
    if (nextMode) {
      document.documentElement.classList.add('dark');
      document.documentElement.setAttribute('data-theme', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      document.documentElement.removeAttribute('data-theme');
    }
    
    try {
      await updateProfile(uid, { darkMode: nextMode });
    } catch (err) {
      showToast("Failed to update theme preference");
    }
  };

  // 3. Toggle Notifications
  const handleToggleNotifications = async () => {
    if (!profile) return;
    const nextState = !profile.notificationsEnabled;
    
    try {
      await updateProfile(uid, { notificationsEnabled: nextState });
      showToast(nextState ? "Notifications enabled" : "Notifications disabled");
    } catch (err) {
      showToast("Failed to update notifications preference");
    }
  };

  // 4. Export JSON
  const handleExportJSON = () => {
    try {
      const exportObj = {
        transactions,
        friends,
        subjects,
        semesters
      };
      
      const dataStr = JSON.stringify(exportObj, null, 2);
      const dataUri = 'data:application/json;charset=utf-8,' + encodeURIComponent(dataStr);
      
      const todayStr = new Date().toISOString().split('T')[0];
      const filename = `proxyledger-export-${todayStr}.json`;
      
      const link = document.createElement('a');
      link.setAttribute('href', dataUri);
      link.setAttribute('download', filename);
      link.click();
      
      showToast("Data exported successfully");
    } catch (err) {
      showToast("Failed to export data");
    }
  };

  // 5. Clear All Transactions
  const handleClearTransactions = async () => {
    try {
      await deleteAllTransactions(uid);
      showToast("All transactions cleared");
    } catch (err) {
      showToast("Failed to clear transactions");
    }
  };

  // 6. Sign Out
  const handleSignOut = async () => {
    try {
      await logOut();
      navigate('/login');
    } catch (err) {
      showToast("Failed to sign out");
    }
  };

  if (!user) return null;

  return (
    <div style={{ boxSizing: 'border-box' }}>
      <style>{`
        .settings-grid-layout {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 24px;
        }
        .full-width-card-col {
          grid-column: span 2;
        }
        .settings-row {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: 16px 0;
        }
        .settings-row:not(:last-child) {
          border-bottom: 1px solid var(--border);
        }
        .danger-card {
          border: 1px solid var(--danger-light) !important;
        }
        @media (max-width: 768px) {
          .settings-grid-layout {
            grid-template-columns: 1fr !important;
          }
          .full-width-card-col {
            grid-column: span 1 !important;
          }
        }
      `}</style>

      {/* Header */}
      <div className="page-header" style={{ marginBottom: '24px' }}>
        <div>
          <h1 className="page-title" style={{ margin: 0, fontSize: '24px', fontWeight: 800, color: 'var(--text-primary)' }}>Settings</h1>
          <p className="page-subtitle" style={{ margin: '4px 0 0 0', fontSize: '14px', color: 'var(--text-secondary)' }}>
            Manage your profile, visual themes, data backups, and account settings.
          </p>
        </div>
      </div>

      <div className="settings-grid-layout">
        
        {/* Card 1 — "Profile" (full width) */}
        <div className="full-width-card-col">
          <div className="card" style={{ padding: '24px', boxSizing: 'border-box' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '20px' }}>
              <img 
                src={user.photoURL || `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(user.displayName || '')}`} 
                alt="Profile" 
                style={{ width: '60px', height: '60px', borderRadius: '50%', objectFit: 'cover' }}
              />
              <div>
                <h2 style={{ fontSize: '20px', fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>
                  {user.displayName || 'Proxy Ledger Owner'}
                </h2>
                <p style={{ fontSize: '14px', color: 'var(--text-secondary)', margin: '2px 0 0 0' }}>
                  {user.email}
                </p>
              </div>
            </div>

            <form onSubmit={handleSaveName} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div className="form-group" style={{ margin: 0 }}>
                <label className="form-label" htmlFor="profile-name" style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-secondary)' }}>
                  Display Name Override
                </label>
                <div style={{ display: 'flex', gap: '12px', marginTop: '6px' }}>
                  <input 
                    id="profile-name"
                    type="text" 
                    className="form-control"
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    placeholder="Enter displayName override..."
                    required
                    style={{ maxWidth: '320px' }}
                  />
                  <button className="btn btn-primary btn-sm" type="submit">
                    Save Name
                  </button>
                </div>
              </div>
            </form>

            <p style={{ fontSize: '12px', color: 'var(--text-light)', margin: '16px 0 0 0', fontWeight: 500 }}>
              Your Google account photo and email cannot be changed here.
            </p>
          </div>
        </div>

        {/* Card 2 — "Appearance" */}
        <div>
          <div className="card" style={{ padding: '24px', height: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column' }}>
            <h3 style={{ fontSize: '16px', fontWeight: 700, color: 'var(--text-primary)', margin: '0 0 16px 0', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Sun size={18} style={{ color: 'var(--primary)' }} />
              <span>Appearance</span>
            </h3>
            
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
              {/* Dark Mode Row */}
              <div className="settings-row">
                <div style={{ paddingRight: '12px' }}>
                  <span style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-primary)', display: 'block' }}>Dark Mode</span>
                  <span style={{ fontSize: '12px', color: 'var(--text-secondary)', display: 'block', marginTop: '2px' }}>Switch to dark theme</span>
                </div>
                <label className="toggle-switch" style={{ flexShrink: 0 }}>
                  <input 
                    type="checkbox"
                    checked={profile?.darkMode || false}
                    onChange={handleToggleDarkMode}
                  />
                  <span className="toggle-slider"></span>
                </label>
              </div>

              {/* Notifications Row */}
              <div className="settings-row">
                <div style={{ paddingRight: '12px' }}>
                  <span style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-primary)', display: 'block' }}>Notifications</span>
                  <span style={{ fontSize: '12px', color: 'var(--text-secondary)', display: 'block', marginTop: '2px' }}>Enable in-app notifications</span>
                </div>
                <label className="toggle-switch" style={{ flexShrink: 0 }}>
                  <input 
                    type="checkbox"
                    checked={profile?.notificationsEnabled || false}
                    onChange={handleToggleNotifications}
                  />
                  <span className="toggle-slider"></span>
                </label>
              </div>
            </div>
          </div>
        </div>

        {/* Card 4 — "About" */}
        <div>
          <div className="card" style={{ padding: '24px', height: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column' }}>
            <h3 style={{ fontSize: '16px', fontWeight: 700, color: 'var(--text-primary)', margin: '0 0 16px 0', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Info size={18} style={{ color: 'var(--primary)' }} />
              <span>About App</span>
            </h3>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', flex: 1 }}>
              <div>
                <span style={{ fontSize: '16px', fontWeight: 700, color: 'var(--text-primary)', display: 'block' }}>ProxyLedger V2</span>
                <span style={{ fontSize: '13px', color: 'var(--text-secondary)', display: 'block', marginTop: '2px' }}>Version 2.0.0</span>
              </div>

              <p style={{ fontSize: '13px', color: 'var(--text-secondary)', lineHeight: 1.5, margin: 0 }}>
                A personal proxy attendance tracker built with React + Firebase.
              </p>

              <div style={{ borderTop: '1px solid var(--border)', paddingTop: '16px', marginTop: 'auto' }}>
                <a 
                  href="https://github.com/NaitikNigotiya/ProxyLedger2" 
                  target="_blank" 
                  rel="noopener noreferrer" 
                  className="btn btn-outline btn-sm btn-icon"
                  style={{ gap: '8px' }}
                >
                  <Globe size={14} />
                  <span>GitHub Repository</span>
                </a>
              </div>
            </div>
          </div>
        </div>

        {/* Card 3 — "Data Management" (Danger Zone) */}
        <div className="full-width-card-col" style={{ marginTop: '12px' }}>
          <div className="card danger-card" style={{ padding: '24px', boxSizing: 'border-box' }}>
            <h3 style={{ fontSize: '16px', fontWeight: 700, color: 'var(--danger)', margin: '0 0 8px 0', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <ShieldAlert size={18} />
              <span>Data Management</span>
            </h3>
            <p style={{ fontSize: '13px', color: 'var(--warning)', margin: '0 0 20px 0', fontWeight: 600 }}>
              These actions are permanent and cannot be undone.
            </p>

            <div style={{ display: 'flex', flexDirection: 'column' }}>
              
              {/* Row 1: Export Data */}
              <div className="settings-row" style={{ flexWrap: 'wrap', gap: '12px' }}>
                <div style={{ flex: 1, minWidth: '240px' }}>
                  <span style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-primary)', display: 'block' }}>Export All Data</span>
                  <span style={{ fontSize: '12px', color: 'var(--text-secondary)', display: 'block', marginTop: '2px' }}>Download your complete data as JSON</span>
                </div>
                <button className="btn btn-outline btn-sm" onClick={handleExportJSON} style={{ flexShrink: 0 }}>
                  <Download size={14} />
                  <span>Export JSON</span>
                </button>
              </div>

              {/* Row 2: Clear Transactions */}
              <div className="settings-row" style={{ flexWrap: 'wrap', gap: '12px' }}>
                <div style={{ flex: 1, minWidth: '240px' }}>
                  <span style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-primary)', display: 'block' }}>Clear All Transactions</span>
                  <span style={{ fontSize: '12px', color: 'var(--text-secondary)', display: 'block', marginTop: '2px' }}>Permanently delete all proxy records</span>
                </div>
                <button className="btn btn-danger btn-sm" onClick={() => setIsClearOpen(true)} style={{ flexShrink: 0 }}>
                  <Trash2 size={14} />
                  <span>Clear Transactions</span>
                </button>
              </div>

              {/* Row 3: Sign Out */}
              <div className="settings-row" style={{ flexWrap: 'wrap', gap: '12px' }}>
                <div style={{ flex: 1, minWidth: '240px' }}>
                  <span style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-primary)', display: 'block' }}>Sign Out</span>
                  <span style={{ fontSize: '12px', color: 'var(--text-secondary)', display: 'block', marginTop: '2px' }}>Sign out of your Google account</span>
                </div>
                <button className="btn btn-outline btn-sm" onClick={() => setIsSignOutOpen(true)} style={{ flexShrink: 0 }}>
                  <LogOut size={14} />
                  <span>Sign Out</span>
                </button>
              </div>

            </div>
          </div>
        </div>

      </div>

      {/* Confirmation Overlay Modals */}
      <ConfirmModal 
        isOpen={isClearOpen}
        onClose={() => setIsClearOpen(false)}
        onConfirm={handleClearTransactions}
        title="Clear All Transaction Logs?"
        message="Are you sure you want to permanently delete all proxy attendance logs from your account? Classmates and subjects will be preserved, but all standings and ledger records will reset. This action cannot be undone."
      />

      <ConfirmModal 
        isOpen={isSignOutOpen}
        onClose={() => setIsSignOutOpen(false)}
        onConfirm={handleSignOut}
        title="Sign Out of Your Account?"
        message="Are you sure you want to sign out of your Google account? Your session will end and you will be redirected to the login page."
      />

    </div>
  );
};

export default SettingsPage;
