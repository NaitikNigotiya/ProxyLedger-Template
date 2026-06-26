import React, { useState, useEffect } from 'react';
import { Download } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{
    outcome: 'accepted' | 'dismissed';
    platform: string;
  }>;
  prompt(): Promise<void>;
}

export const InstallPrompt: React.FC = () => {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    // 1. Check if already installed
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches 
      || (window.navigator as any).standalone === true;
    
    if (isStandalone) {
      return;
    }

    // 2. Check if dismissed this session
    const isDismissed = sessionStorage.getItem('pwa-dismissed') === 'true';
    if (isDismissed) {
      return;
    }

    const handleBeforeInstallPrompt = (e: Event) => {
      // Prevent the mini-infobar from appearing on mobile
      e.preventDefault();
      // Store the event so it can be triggered later
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      // Show the install banner
      setIsVisible(true);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    };
  }, []);

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;
    
    // Show the install prompt
    await deferredPrompt.prompt();
    
    // Wait for the user to respond to the prompt
    const { outcome } = await deferredPrompt.userChoice;
    console.log(`PWA install prompt outcome: ${outcome}`);
    
    // Clear the deferred prompt variable
    setDeferredPrompt(null);
    setIsVisible(false);
  };

  const handleDismissClick = () => {
    setIsVisible(false);
    sessionStorage.setItem('pwa-dismissed', 'true');
  };

  if (!isVisible) return null;

  return (
    <div className="pwa-install-banner">
      <style>{`
        .pwa-install-banner {
          position: fixed;
          bottom: 80px;
          left: 50%;
          transform: translateX(-50%);
          z-index: 1000;
          background-color: var(--card);
          border: 1px solid var(--border);
          border-radius: var(--radius-lg);
          box-shadow: var(--shadow-premium);
          padding: 16px 20px;
          display: flex;
          align-items: center;
          gap: 16px;
          width: 90%;
          max-width: 480px;
          animation: slideUpFade 0.4s cubic-bezier(0.16, 1, 0.3, 1);
          box-sizing: border-box;
        }

        .pwa-prompt-icon-container {
          display: flex;
          align-items: center;
          justify-content: center;
          width: 40px;
          height: 40px;
          border-radius: var(--radius-md);
          background-color: var(--primary-light);
          color: var(--primary);
          flex-shrink: 0;
        }

        .pwa-prompt-content {
          flex: 1;
          min-width: 0;
        }

        .pwa-prompt-title {
          font-size: 14px;
          font-weight: 600;
          color: var(--text-primary);
          margin-bottom: 2px;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .pwa-prompt-subtitle {
          font-size: 12px;
          color: var(--text-secondary);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .pwa-prompt-actions {
          display: flex;
          gap: 8px;
          flex-shrink: 0;
        }

        /* Custom style for ghost button since it is not globally defined */
        .btn-ghost {
          background-color: transparent;
          color: var(--text-secondary);
          border: 1px solid transparent;
        }

        .btn-ghost:hover {
          background-color: var(--border);
          color: var(--text-primary);
        }

        @keyframes slideUpFade {
          from {
            opacity: 0;
            transform: translate(-50%, 20px);
          }
          to {
            opacity: 1;
            transform: translate(-50%, 0);
          }
        }

        @media (max-width: 480px) {
          .pwa-install-banner {
            padding: 12px 16px;
            gap: 12px;
            bottom: 76px;
          }
          .pwa-prompt-icon-container {
            width: 36px;
            height: 36px;
          }
        }
      `}</style>
      
      <div className="pwa-prompt-icon-container">
        <Download size={20} />
      </div>
      
      <div className="pwa-prompt-content">
        <div className="pwa-prompt-title">Install ProxyLedger</div>
        <div className="pwa-prompt-subtitle">Add to home screen</div>
      </div>
      
      <div className="pwa-prompt-actions">
        <button className="btn btn-ghost btn-sm" onClick={handleDismissClick}>
          Dismiss
        </button>
        <button className="btn btn-primary btn-sm" onClick={handleInstallClick}>
          Install
        </button>
      </div>
    </div>
  );
};

export default InstallPrompt;
