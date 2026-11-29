import React from 'react';
import { User } from 'firebase/auth';
import { toBengaliNum } from '../utils/bengali';
import { UserAvatar } from './UserAvatar';

interface TopAppBarProps {
  currentUser: User | null;
  isOnline: boolean;
  pendingSyncCount: number;
  isSyncing: boolean;
  onSyncClick: () => void;
  onOpenAccount: () => void;
  onSearchClick: () => void;
}

export const TopAppBar: React.FC<TopAppBarProps> = ({
  currentUser,
  isOnline,
  pendingSyncCount,
  isSyncing,
  onSyncClick,
  onOpenAccount,
  onSearchClick,
}) => {
  const syncLabel = !isOnline
    ? 'অফলাইন'
    : isSyncing
    ? 'সিঙ্ক...'
    : pendingSyncCount > 0
    ? `সিঙ্ক (${toBengaliNum(pendingSyncCount)})`
    : 'অনলাইন';

  const syncBg = !isOnline
    ? 'var(--md-sys-color-warning-container)'
    : currentUser
    ? 'var(--md-sys-color-success-container)'
    : 'var(--md-sys-color-surface-container-high)';

  const syncColor = !isOnline
    ? 'var(--md-sys-color-warning)'
    : currentUser
    ? 'var(--md-sys-color-success)'
    : 'var(--md-sys-color-on-surface-variant)';

  return (
    <header className="md3-top-app-bar">
      <div className="flex items-center gap-3 min-w-0">
        <img
          src="./icon.png"
          alt="বিদ্যুৎ বিল লোগো"
          style={{
            width: '44px',
            height: '44px',
            borderRadius: '14px',
            objectFit: 'cover',
            flexShrink: 0,
            boxShadow: 'var(--md-elevation-1)',
          }}
        />
        <h1
          style={{
            margin: 0,
            fontSize: '21px',
            fontWeight: 800,
            color: 'var(--md-sys-color-on-surface)',
            letterSpacing: '-0.3px',
            lineHeight: 1.2,
            whiteSpace: 'nowrap',
          }}
        >
          বিদ্যুৎ বিল
        </h1>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {/* Search Button */}
        <button
          type="button"
          className="md3-icon-btn"
          onClick={onSearchClick}
          title="গ্রাহক খুঁজুন"
          aria-label="খুঁজুন"
        >
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
        </button>

        {/* Compact Material You Online / Offline Sync Pill Button (replaces Theme Toggle) */}
        <button
          type="button"
          onClick={onSyncClick}
          title={
            !isOnline
              ? 'অফলাইন মোড সচল — ট্যাপ করে বিস্তারিত দেখুন'
              : 'অনলাইন সিঙ্ক বাটন — ট্যাপ করে সিঙ্ক করুন'
          }
          aria-label="অনলাইন ও অফলাইন সিঙ্ক"
          style={{
            height: '44px',
            padding: '0 14px',
            borderRadius: '9999px',
            border: 'none',
            backgroundColor: syncBg,
            color: syncColor,
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            fontSize: '13px',
            fontWeight: 700,
            cursor: 'pointer',
            flexShrink: 0,
            transition: 'transform 0.14s ease, background-color 0.2s ease',
          }}
        >
          {!isOnline ? (
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.3"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <line x1="1" y1="1" x2="23" y2="23" />
              <path d="M16.72 11.06A10.94 10.94 0 0 1 19 12.55" />
              <path d="M5 12.55a10.94 10.94 0 0 1 5.17-2.39" />
              <path d="M10.71 5.05A16 16 0 0 1 22.58 9" />
              <path d="M1.42 9a15.91 15.91 0 0 1 4.7-2.88" />
              <path d="M8.53 16.11a6 6 0 0 1 6.95 0" />
              <line x1="12" y1="20" x2="12.01" y2="20" />
            </svg>
          ) : (
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
              className={isSyncing ? 'md3-spin' : ''}
            >
              <polyline points="23 4 23 10 17 10" />
              <polyline points="1 20 1 14 7 14" />
              <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
            </svg>
          )}
          <span>{syncLabel}</span>
        </button>

        {/* Account Avatar Button */}
        <button
          type="button"
          className="md3-icon-btn p-0"
          onClick={onOpenAccount}
          title="Google অ্যাকাউন্ট"
          aria-label="অ্যাকাউন্ট"
          style={{
            width: '46px',
            height: '46px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <UserAvatar user={currentUser} size={40} showStatusDot={true} />
        </button>
      </div>
    </header>
  );
};
