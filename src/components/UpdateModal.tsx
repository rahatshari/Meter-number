import React, { useState } from 'react';
import {
  AppUpdateInfo,
  cleanChangelogItems,
  triggerApkUpdateDownload,
  markVersionDownloadedInSession,
} from '../utils/appUpdater';
import { toBengaliNum } from '../utils/bengali';

interface UpdateModalProps {
  isOpen: boolean;
  onClose: () => void;
  updateInfo: AppUpdateInfo;
  isChecking: boolean;
  autoUpdateEnabled: boolean;
  onToggleAutoUpdate: (enabled: boolean) => void;
  onCheckAgain: () => Promise<void>;
  onShowToast: (msg: string) => void;
}

export const UpdateModal: React.FC<UpdateModalProps> = ({
  isOpen,
  onClose,
  updateInfo,
  isChecking,
  autoUpdateEnabled,
  onToggleAutoUpdate,
  onCheckAgain,
  onShowToast,
}) => {
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState(0);
  const [downloadStatusText, setDownloadStatusText] = useState('APK ডাউনলোড হচ্ছে...');
  const [installTriggered, setInstallTriggered] = useState(false);

  if (!isOpen) return null;

  const handleStartUpdate = () => {
    setIsDownloading(true);
    setDownloadProgress(6);
    setDownloadStatusText('নতুন আপডেট ডাউনলোড হচ্ছে...');

    triggerApkUpdateDownload(updateInfo.apkDownloadUrl, (pct, status, errorMsg) => {
      setDownloadProgress(pct);
      if (status === 'downloading') {
        setDownloadStatusText('অ্যাপের ভেতরেই নতুন ভার্সন ডাউনলোড হচ্ছে...');
      } else if (status === 'installing') {
        setDownloadStatusText(
          errorMsg || 'ডাউনলোড সম্পন্ন! ইনস্টলার চালু হচ্ছে...'
        );
      } else if (status === 'done') {
        markVersionDownloadedInSession(updateInfo.latestVersionCode);
        setInstallTriggered(true);
        setDownloadStatusText('ডাউনলোড সম্পন্ন! এখন Update / Install ট্যাপ করুন।');
        onShowToast('📥 ডাউনলোড সম্পন্ন! পপআপে Update বাটনে ট্যাপ করুন।');
        setTimeout(() => {
          setIsDownloading(false);
          setDownloadProgress(0);
          onClose();
        }, 1500);
      } else if (status === 'error') {
        setIsDownloading(false);
        setDownloadProgress(0);
        onShowToast(
          errorMsg
            ? `আপডেট সমস্যা: ${errorMsg}`
            : 'ডাউনলোডে সমস্যা হয়েছে, পুনরায় চেষ্টা করুন।'
        );
      }
    });
  };

  const changeItems = cleanChangelogItems(updateInfo.releaseNotes);
  const showUpdateButton = updateInfo.hasUpdate && !installTriggered;

  return (
    <div className="md3-overlay" onClick={onClose}>
      <div
        className="md3-sheet"
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: '460px' }}
        role="dialog"
        aria-modal="true"
        aria-labelledby="apk-update-modal-title"
      >
        <div className="md3-drag-handle" />

        {/* Header with new modern App Logo */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px', marginBottom: '16px' }}>
          <img
            src="./icon.png"
            alt="বিদ্যুৎ বিল লোগো"
            style={{
              width: '52px',
              height: '52px',
              borderRadius: '16px',
              objectFit: 'cover',
              boxShadow: 'var(--md-elevation-1)',
              flexShrink: 0,
            }}
          />
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <h3
                id="apk-update-modal-title"
                style={{
                  fontSize: '18.5px',
                  fontWeight: 800,
                  color: 'var(--md-sys-color-on-surface)',
                  margin: 0,
                }}
              >
                অ্যাপ আপডেট
              </h3>
              <span
                style={{
                  fontSize: '11.5px',
                  fontWeight: 700,
                  padding: '4px 10px',
                  borderRadius: '999px',
                  backgroundColor: updateInfo.hasUpdate
                    ? 'var(--md-sys-color-warning-container)'
                    : 'var(--md-sys-color-success-container)',
                  color: updateInfo.hasUpdate
                    ? 'var(--md-sys-color-warning)'
                    : 'var(--md-sys-color-success)',
                }}
              >
                {updateInfo.hasUpdate ? 'নতুন আপডেট প্রস্তুত!' : 'আপ-টু-ডেট'}
              </span>
            </div>
            <p
              style={{
                fontSize: '13px',
                color: 'var(--md-sys-color-on-surface-variant)',
                margin: '3px 0 0',
              }}
            >
              বর্তমান ভার্সন: v{toBengaliNum(updateInfo.currentVersion)}
              {updateInfo.hasUpdate && ` → নতুন: v${toBengaliNum(updateInfo.latestVersion)}`}
            </p>
          </div>
        </div>

        {/* Auto-Update On / Off Switch Card */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            padding: '12px 16px',
            borderRadius: '18px',
            backgroundColor: 'var(--md-sys-color-surface-container-high)',
            marginBottom: '14px',
          }}
        >
          <div>
            <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--md-sys-color-on-surface)' }}>
              🔄 অটো-আপডেট নোটিফিকেশন
            </div>
            <div style={{ fontSize: '12px', color: 'var(--md-sys-color-on-surface-variant)', marginTop: '2px' }}>
              {autoUpdateEnabled
                ? 'চালু আছে — নতুন ভার্সন এলে স্বয়ংক্রিয়ভাবে জানাবে'
                : 'বন্ধ আছে'}
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={autoUpdateEnabled}
            onClick={() => onToggleAutoUpdate(!autoUpdateEnabled)}
            style={{
              padding: '8px 16px',
              borderRadius: '999px',
              border: 'none',
              backgroundColor: autoUpdateEnabled
                ? 'var(--md-sys-color-primary)'
                : 'var(--md-sys-color-surface-container-highest)',
              color: autoUpdateEnabled
                ? 'var(--md-sys-color-on-primary)'
                : 'var(--md-sys-color-on-surface-variant)',
              fontSize: '12.5px',
              fontWeight: 700,
              cursor: 'pointer',
              whiteSpace: 'nowrap',
              flexShrink: 0,
            }}
          >
            {autoUpdateEnabled ? '✓ চালু' : 'বন্ধ'}
          </button>
        </div>

        {/* If already on latest version, show clear Up-To-Date confirmation (NEVER prompt to download same version again!) */}
        {!showUpdateButton && !isDownloading ? (
          <div
            style={{
              padding: '18px 16px',
              borderRadius: '20px',
              backgroundColor: 'var(--md-sys-color-success-container)',
              color: 'var(--md-sys-color-on-success-container)',
              textAlign: 'center',
              marginBottom: '16px',
            }}
          >
            <div style={{ fontSize: '28px', marginBottom: '6px' }}>✅</div>
            <div style={{ fontSize: '15.5px', fontWeight: 800 }}>
              আপনি সর্বশেষ ভার্সন (v{toBengaliNum(updateInfo.currentVersion)}) ব্যবহার করছেন
            </div>
            <div style={{ fontSize: '13px', marginTop: '4px', opacity: 0.9 }}>
              বর্তমানে নতুন কোনো আপডেট ডাউনলোড করার প্রয়োজন নেই।
            </div>
          </div>
        ) : (
          <div
            style={{
              padding: '14px',
              borderRadius: '18px',
              backgroundColor: 'var(--md-sys-color-surface-dim)',
              marginBottom: '16px',
              maxHeight: '190px',
              overflowY: 'auto',
            }}
          >
            <div
              style={{
                fontSize: '13.5px',
                fontWeight: 700,
                color: 'var(--md-sys-color-on-surface)',
                marginBottom: '8px',
              }}
            >
              📋 নতুন পরিবর্তনসমূহ (v{toBengaliNum(updateInfo.latestVersion)}):
            </div>

            {changeItems.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {changeItems.map((line, index) => (
                  <div
                    key={index}
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: '8px',
                      padding: '8px 12px',
                      borderRadius: '12px',
                      backgroundColor: 'var(--md-sys-color-surface-container)',
                      fontSize: '13px',
                      color: 'var(--md-sys-color-on-surface)',
                      lineHeight: 1.45,
                    }}
                  >
                    <span style={{ color: 'var(--md-sys-color-primary)', fontWeight: 800 }}>•</span>
                    <span style={{ flex: 1 }}>{line}</span>
                  </div>
                ))}
              </div>
            ) : (
              <div style={{ fontSize: '13px', color: 'var(--md-sys-color-on-surface-variant)' }}>
                • অ্যাপের পারফরম্যান্স ও ডিজাইন উন্নত করা হয়েছে।
              </div>
            )}
          </div>
        )}

        {/* Live In-App Download Progress Bar */}
        {isDownloading && (
          <div style={{ marginBottom: '16px' }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: '13px',
                fontWeight: 700,
                marginBottom: '8px',
                color: 'var(--md-sys-color-primary)',
              }}
            >
              <span>{downloadStatusText}</span>
              <span>{toBengaliNum(downloadProgress)}%</span>
            </div>
            <div
              style={{
                width: '100%',
                height: '10px',
                borderRadius: '999px',
                backgroundColor: 'var(--md-sys-color-surface-container-highest)',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  width: `${downloadProgress}%`,
                  height: '100%',
                  backgroundColor: 'var(--md-sys-color-primary)',
                  transition: 'width 0.25s ease',
                }}
              />
            </div>
          </div>
        )}

        {/* Action Buttons */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {(showUpdateButton || isDownloading) && (
            <button
              type="button"
              className="md3-btn-filled"
              disabled={isDownloading}
              onClick={handleStartUpdate}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" y1="15" x2="12" y2="3" />
              </svg>
              {isDownloading
                ? `ডাউনলোড হচ্ছে (${toBengaliNum(downloadProgress)}%)...`
                : `এখনই অ্যাপের ভেতর আপডেট করুন (v${toBengaliNum(updateInfo.latestVersion)})`}
            </button>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
            <button
              type="button"
              className="md3-btn-tonal"
              disabled={isChecking || isDownloading}
              onClick={onCheckAgain}
            >
              {isChecking ? 'চেক হচ্ছে...' : '🔄 আপডেট চেক'}
            </button>

            <button
              type="button"
              className="md3-btn-outlined"
              onClick={onClose}
            >
              বন্ধ করুন
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
