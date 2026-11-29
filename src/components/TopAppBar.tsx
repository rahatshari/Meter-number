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
  const syncBg = !isOnline
    ? 'var(--md-sys-color-warning-container)'
    : currentUser
    ? 'var(--md-sys-color-success-container)'
    : 'var(--md-sys-color-surface-container-high)';

  const syncColor = !isOnline
    ? 'var(--md-sys-color-warning)'
    : currentUser
    ? 'var(--md-sys-color-success)'
    : 'var(--md-sys-color-on-surface)';

  return (
    <header
      className="md3-top-app-bar"
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '12px',
      }}
    >
      {/* Left Brand Group — properly constrained so text NEVER overlaps right buttons */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
          minWidth: 0,
          flex: '1 1 auto',
          overflow: 'hidden',
        }}
      >
        <img
          src="./icon.png"
          alt="বিদ্যুৎ বিল লোগো"
          style={{
            width: '40px',
            height: '40px',
            borderRadius: '13px',
            objectFit: 'cover',
            flexShrink: 0,
            boxShadow: 'var(--md-elevation-1)',
          }}
        />
        <h1
          style={{
            margin: 0,
            fontSize: '19.5px',
            fontWeight: 800,
            color: 'var(--md-sys-color-on-surface)',
            letterSpacing: '-0.2px',
            lineHeight: 1.25,
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          বিদ্যুৎ বিল
        </h1>
      </div>

      {/* Right Action Icons Group — compact 42px circular Material You buttons */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          flexShrink: 0,
        }}
      >
        {/* Search Button */}
        <button
          type="button"
          className="md3-icon-btn"
          onClick={onSearchClick}
          title="গ্রাহক খুঁজুন"
          aria-label="খুঁজুন"
          style={{ width: '42px', height: '42px' }}
        >
          <svg
            width="21"
            height="21"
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

        {/* Online / Offline Sync Circular Icon Button (exact replacement for former Dark/Light button) */}
        <button
          type="button"
          className="md3-icon-btn"
          onClick={onSyncClick}
          title={
            !isOnline
              ? 'অফলাইন মোড সচল'
              : currentUser
              ? 'অনলাইন ক্লাউড সিঙ্ক সক্রিয় — ট্যাপ করে সিঙ্ক করুন'
              : 'ক্লাউড সিঙ্ক চালু করতে ট্যাপ করুন'
          }
          aria-label="অনলাইন ও অফলাইন সিঙ্ক"
          style={{
            width: '42px',
            height: '42px',
            position: 'relative',
            backgroundColor: syncBg,
            color: syncColor,
          }}
        >
          {!isOnline ? (
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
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
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.3"
              strokeLinecap="round"
              strokeLinejoin="round"
              className={isSyncing ? 'md3-spin' : ''}
            >
              <polyline points="23 4 23 10 17 10" />
              <polyline points="1 20 1 14 7 14" />
              <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
            </svg>
          )}

          {/* Status Dot or Pending Count Badge */}
          {pendingSyncCount > 0 ? (
            <span
              style={{
                position: 'absolute',
                top: '-2px',
                right: '-2px',
                minWidth: '17px',
                height: '17px',
                padding: '0 4px',
                borderRadius: '999px',
                backgroundColor: 'var(--md-sys-color-warning)',
                color: '#FFFFFF',
                fontSize: '10px',
                fontWeight: 800,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                border: '2px solid var(--md-sys-color-surface)',
              }}
            >
              {toBengaliNum(pendingSyncCount)}
            </span>
          ) : (
            <span
              style={{
                position: 'absolute',
                bottom: '2px',
                right: '2px',
                width: '9px',
                height: '9px',
                borderRadius: '50%',
                backgroundColor: !isOnline
                  ? 'var(--md-sys-color-warning)'
                  : currentUser
                  ? 'var(--md-sys-color-success)'
                  : 'var(--md-sys-color-outline)',
                border: '1.5px solid var(--md-sys-color-surface)',
              }}
            />
          )}
        </button>

        {/* Account Avatar Button */}
        <button
          type="button"
          className="md3-icon-btn"
          onClick={onOpenAccount}
          title="Google অ্যাকাউন্ট"
          aria-label="অ্যাকাউন্ট"
          style={{
            width: '42px',
            height: '42px',
            padding: 0,
          }}
        >
          <UserAvatar user={currentUser} size={38} showStatusDot={true} />
        </button>
      </div>
    </header>
  );
};
