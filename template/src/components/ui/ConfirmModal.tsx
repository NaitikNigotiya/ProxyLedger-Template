import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { Modal } from './Modal';

interface ConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  isDanger?: boolean;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
  title,
  message,
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  isDanger = false
}) => {
  const footer = (
    <>
      <button className="btn btn-outline" onClick={onClose}>
        {cancelText}
      </button>
      <button 
        className={`btn ${isDanger ? 'btn-danger' : 'btn-primary'}`}
        onClick={onConfirm}
      >
        {confirmText}
      </button>
    </>
  );

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={title} footer={footer}>
      <div style={{ display: 'flex', gap: '16px', alignItems: 'flex-start' }}>
        {isDanger && (
          <div 
            style={{ 
              padding: '10px', 
              backgroundColor: 'var(--danger-light)', 
              borderRadius: 'var(--radius-sm)', 
              color: 'var(--danger)',
              flexShrink: 0 
            }}
          >
            <AlertTriangle size={24} />
          </div>
        )}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <p style={{ fontSize: '14px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
            {message}
          </p>
        </div>
      </div>
    </Modal>
  );
};
export default ConfirmModal;
