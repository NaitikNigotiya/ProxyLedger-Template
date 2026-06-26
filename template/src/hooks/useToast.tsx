import React, { createContext, useContext, useState, useCallback } from 'react';

export interface ToastOptions {
  undoCallback?: () => void;
  duration?: number; // duration in milliseconds
}

export interface ToastItem {
  id: string;
  message: string;
  undoCallback?: () => void;
}

interface ToastContextType {
  showToast: (message: string, options?: ToastOptions) => void;
  toasts: ToastItem[];
  dismissToast: (id: string) => void;
}

const ToastContext = createContext<ToastContextType | undefined>(undefined);

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismissToast = useCallback((id: string) => {
    setToasts(prev => prev.filter(toast => toast.id !== id));
  }, []);

  const showToast = useCallback((message: string, options?: ToastOptions) => {
    const id = Math.random().toString(36).substring(2, 9);
    const duration = options?.duration || 4000; // default 4 seconds

    setToasts(prev => [...prev, {
      id,
      message,
      undoCallback: options?.undoCallback
    }]);

    setTimeout(() => {
      dismissToast(id);
    }, duration);
  }, [dismissToast]);

  return (
    <ToastContext.Provider value={{ showToast, toasts, dismissToast }}>
      {children}
    </ToastContext.Provider>
  );
};

export const useToast = () => {
  const context = useContext(ToastContext);
  if (context === undefined) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return context;
};
