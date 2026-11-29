import React from 'react';
import { User } from 'firebase/auth';
import { Customer } from '../types';
import { UserAvatar } from './UserAvatar';
import { getCleanUserEmail } from '../utils/authHelpers';
import { toBengaliNum } from '../utils/bengali';

interface AccountModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: User | null;
  customers: Customer[];
  pendingSyncCount: number;
  isSyncing: boolean;
  onLogout: () => Promise<void>;
}

export const AccountModal: React.FC<AccountModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  customers,
  pendingSyncCount,
  isSyncing,
  onLogout,
}) => {
  if (!isOpen || !currentUser) return null;

  const cleanEmail = getCleanUserEmail(currentUser);
  const displayName =
    currentUser.displayName && !currentUser.displayName.includes('+biddut')
      ? currentUser.displayName
      : cleanEmail.split('@')[0] || 'সম্মানিত ব্যবহারকারী';

  return (
    <div className="md3-overlay" onClick={onClose}>
      <div
        className="md3-sheet"
        style={{ maxWidth: '400px' }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="account-modal-title"
      >
        <div className="md3-drag-handle" />

        <div style={{ textAlign: 'center', marginBottom: '16px' }}>
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '8px' }}>
            <UserAvatar user={currentUser} size={62} showStatusDot={true} />
          </div>

          <h3
            id="account-modal-title"
            style={{
              margin: '0 0 2px',
              fontSize: '17px',
              fontWeight: 700,
              color: 'var(--md-sys-color-on-surface)',
            }}
          >
            {displayName}
          </h3>
          <p
            style={{
              margin: 0,
              fontSize: '12.5px',
              color: 'var(--md-sys-color-on-surface-variant)',
              wordBreak: 'break-all',
            }}
          >
            {cleanEmail}
          </p>
          <div
            style={{
              marginTop: '6px',
              fontSize: '11.5px',
              fontWeight: 700,
              color: 'var(--md-sys-color-success)',
            }}
          >
            ✓ Google ক্লাউড সিঙ্ক সক্রিয়
          </div>
        </div>

        <div
          style={{
            backgroundColor: 'var(--md-sys-color-surface)',
            border: '1px solid var(--md-sys-color-outline-variant)',
            borderRadius: '14px',
            padding: '12px 14px',
            marginBottom: '14px',
            fontSize: '12.5px',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>মোট সংরক্ষিত গ্রাহক:</span>
            <strong style={{ color: 'var(--md-sys-color-primary)' }}>
              {toBengaliNum(customers.length)} জন
            </strong>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>ক্লাউড সিঙ্ক অবস্থা:</span>
            <strong
              style={{
                color:
                  isSyncing || pendingSyncCount > 0
                    ? 'var(--md-sys-color-warning)'
                    : 'var(--md-sys-color-success)',
              }}
            >
              {isSyncing
                ? '⏳ সিঙ্ক হচ্ছে...'
                : pendingSyncCount > 0
                ? `${toBengaliNum(pendingSyncCount)}টি আপলোড বাকি`
                : '✓ সব তথ্য সিঙ্ক আছে'}
            </strong>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <button
            type="button"
            className="md3-btn-outlined md3-btn-danger"
            onClick={async () => {
              await onLogout();
              onClose();
            }}
          >
            🚪 লগআউট করুন
          </button>

          <button
            type="button"
            className="md3-btn-outlined"
            style={{ borderColor: 'transparent', color: 'var(--md-sys-color-on-surface-variant)' }}
            onClick={onClose}
          >
            বন্ধ করুন
          </button>
        </div>
      </div>
    </div>
  );
};
