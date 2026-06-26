import React, { useState } from 'react';
import { Outlet } from 'react-router-dom';
import Sidebar from './Sidebar';
import Topbar from './Topbar';
import InstallPrompt from '../ui/InstallPrompt';

export const AppLayout: React.FC = () => {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  const toggleSidebar = () => setIsSidebarOpen(prev => !prev);
  const closeSidebar = () => setIsSidebarOpen(false);

  return (
    <div className="app-layout-container">
      {/* Self-contained responsive CSS for AppLayout structure */}
      <style>{`
        .app-layout-container {
          display: flex;
          min-height: 100vh;
          width: 100vw;
          position: relative;
          background-color: var(--background);
          box-sizing: border-box;
          overflow-x: hidden;
        }

        .content-wrapper {
          flex: 1;
          margin-left: var(--sidebar-width);
          display: flex;
          flex-direction: column;
          transition: var(--transition-normal);
          min-width: 0;
          box-sizing: border-box;
        }

        .main-content {
          padding: 32px;
          flex: 1;
          min-height: calc(100vh - var(--topbar-height));
          box-sizing: border-box;
        }

        .sidebar-overlay {
          display: none;
          position: fixed;
          inset: 0;
          background: rgba(0, 0, 0, 0.4);
          backdrop-filter: blur(2px);
          z-index: 99;
          transition: opacity 0.25s ease;
        }

        .sidebar-overlay.active {
          display: block;
        }

        @media (max-width: 768px) {
          .content-wrapper {
            margin-left: 0;
          }
          .main-content {
            padding: 20px;
          }
        }
      `}</style>

      {/* Backdrop overlay on mobile */}
      <div 
        className={`sidebar-overlay ${isSidebarOpen ? 'active' : ''}`} 
        onClick={closeSidebar}
      />

      {/* Sidebar Navigation */}
      <Sidebar isOpen={isSidebarOpen} onClose={closeSidebar} />

      {/* Main Content Pane */}
      <div className="content-wrapper">
        <Topbar onMenuClick={toggleSidebar} />
        <main className="main-content">
          <Outlet />
          <InstallPrompt />
        </main>
      </div>
    </div>
  );
};

export default AppLayout;
