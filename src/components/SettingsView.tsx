import React, { useState, useRef } from 'react';
import { User } from 'firebase/auth';
import { Customer, ThemeMode } from '../types';
import { toBengaliNum } from '../utils/bengali';
import { AppUpdateInfo } from '../utils/appUpdater';
import { getCleanUserEmail } from '../utils/authHelpers';

interface SettingsViewProps {
  currentUser: User | null;
  themeMode: ThemeMode;
  pendingSyncCount: number;
  isSyncing: boolean;
  updateInfo: AppUpdateInfo;
  isCheckingUpdate: boolean;
  autoUpdateEnabled: boolean;
  onToggleAutoUpdate: (enabled: boolean) => void;
  onToggleTheme: () => void;
  onCheckForUpdate: () => Promise<void>;
  onOpenUpdateModal: () => void;
  onGoogleLogin: () => Promise<void>;
  onLogout: () => Promise<void>;
  customers: Customer[];
  onImportCustomers: (importedList: Customer[], mode: 'merge' | 'replace') => Promise<void>;
  onShowToast: (msg: string) => void;
  onShowConfirm: (title: string, message: string, okText: string, onOk: () => void) => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  currentUser,
  themeMode,
  pendingSyncCount,
  isSyncing,
  updateInfo,
  isCheckingUpdate,
  autoUpdateEnabled,
  onToggleAutoUpdate,
  onToggleTheme,
  onCheckForUpdate,
  onOpenUpdateModal,
  onGoogleLogin,
  onLogout,
  customers,
  onImportCustomers,
  onShowToast,
  onShowConfirm,
}) => {
  const [mergeMode, setMergeMode] = useState<'merge' | 'replace'>('merge');
  const [selectedFile, setSelectedFile] = useState<{
    name: string;
    size: string;
    customerList: Customer[];
  } | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFile = (file: File) => {
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const text = e.target?.result as string;
        const parsed = JSON.parse(text);
        let list: any[] = [];
        if (Array.isArray(parsed)) {
          list = parsed;
        } else if (parsed && Array.isArray(parsed.customers)) {
          list = parsed.customers;
        } else {
          onShowToast('ভুল ফরম্যাট! ফাইলে গ্রাহকদের তথ্য পাওয়া যায়নি।');
          return;
        }

        const normalized: Customer[] = list.map((item, idx) => ({
          id: item.id ? parseFloat(item.id) || item.id : Date.now() + idx,
          name: String(item.name || '').trim(),
          father: String(item.father || item.fatherName || '').trim(),
          mother: String(item.mother || item.motherName || '').trim(),
          address: String(item.address || '').trim(),
          mobile: String(item.mobile || '').trim(),
          sms: String(item.sms || item.smsAccount || item.meterNumber || '').trim(),
          dueDate: String(item.dueDate || '').trim(),
          group: String(item.group || '').trim(),
          lastPaidMonth: String(item.lastPaidMonth || '').trim(),
          userId: item.userId,
        }));

        setSelectedFile({
          name: file.name,
          size: (file.size / 1024).toFixed(1) + ' KB',
          customerList: normalized,
        });
      } catch {
        onShowToast('ফাইল পড়তে ত্রুটি হয়েছে। সঠিক .json ফাইল দিন।');
      }
    };
    reader.readAsText(file);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleFile(file);
    e.target.value = '';
  };

  const executeImport = async () => {
    if (!selectedFile) return;

    if (mergeMode === 'replace') {
      onShowConfirm(
        'সম্পূর্ণ প্রতিস্থাপন নিশ্চিত করুন',
        'বর্তমান সকল গ্রাহক ডেটা মুছে ফেলে এই ব্যাকআপ ফাইলের ডেটা দ্বারা প্রতিস্থাপিত হবে। আপনি কি নিশ্চিত?',
        'প্রতিস্থাপন করুন',
        async () => {
          setIsImporting(true);
          try {
            await onImportCustomers(selectedFile.customerList, 'replace');
            setSelectedFile(null);
          } finally {
            setIsImporting(false);
          }
        }
      );
    } else {
      setIsImporting(true);
      try {
        await onImportCustomers(selectedFile.customerList, 'merge');
        setSelectedFile(null);
      } finally {
        setIsImporting(false);
      }
    }
  };

  const handleExportJSON = () => {
    const now = new Date();
    const datePart = now.toISOString().slice(0, 10);
    const timePart = `${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`;
    const fileName = `Biddut_Bill_Backup_${datePart}_${timePart}.json`;
    const jsonString = JSON.stringify(
      {
        app: 'বিদ্যুৎ বিল',
        exportedAt: now.toISOString(),
        totalCustomers: customers.length,
        customers,
        groups: [],
      },
      null,
      2
    );

    // 1. Inside Android APK: Save directly into phone's Downloads folder via native MediaStore
    if (typeof window !== 'undefined' && typeof window.AndroidApkUpdater?.downloadJsonBackupToPhone === 'function') {
      window.__onJsonBackupSaved = (success, savedName, err) => {
        if (success) {
          onShowToast(`✅ ফোনের Downloads ফোল্ডারে সেভ হয়েছে (${savedName})!`);
        } else {
          onShowToast(err ? `ব্যাকআপ সেভ ত্রুটি: ${err}` : 'ফাইল সেভ করা যায়নি');
        }
      };
      window.AndroidApkUpdater.downloadJsonBackupToPhone(jsonString, fileName);
      return;
    }

    // 2. Fallback for older APK builds without downloadJsonBackupToPhone
    if (typeof window !== 'undefined' && typeof window.AndroidApkUpdater?.saveBackupToGoogleDrive === 'function') {
      window.AndroidApkUpdater.saveBackupToGoogleDrive(jsonString, fileName);
      onShowToast('📂 ব্যাকআপ ফাইল সেভ করতে ফোল্ডার বা অ্যাপ সিলেক্ট করুন');
      return;
    }

    // 3. Mobile & Desktop Web Browsers: Append anchor to DOM and delay revokeObjectURL so mobile download manager completes
    try {
      const blob = new Blob([jsonString], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      setTimeout(() => {
        if (a.parentNode) a.parentNode.removeChild(a);
        URL.revokeObjectURL(url);
      }, 10000);
      onShowToast(`✅ ব্যাকআপ ডাউনলোড শুরু হয়েছে (${fileName})!`);
    } catch {
      onShowToast('ডাউনলোড শুরু করা যায়নি, আবার চেষ্টা করুন');
    }
  };

  const handleGoogleSignInClick = async () => {
    setIsLoggingIn(true);
    try {
      await onGoogleLogin();
    } catch {
      // handled in App
    } finally {
      setIsLoggingIn(false);
    }
  };

  return (
    <div style={{ paddingBottom: '96px' }}>
      {/* SECTION 1: Google Login Only */}
      <div className="md3-card" style={{ marginBottom: '16px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '12px' }}>
          <div
            style={{
              width: '40px',
              height: '40px',
              borderRadius: '12px',
              backgroundColor: 'var(--md-sys-color-primary-container)',
              color: 'var(--md-sys-color-on-primary-container)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z" />
            </svg>
          </div>
          <div>
            <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 700, color: 'var(--md-sys-color-on-surface)' }}>
              Google অ্যাকাউন্ট
            </h3>
            <p style={{ margin: 0, fontSize: '12px', color: 'var(--md-sys-color-on-surface-variant)' }}>
              Google লগইন থাকলে সকল তথ্য স্বয়ংক্রিয়ভাবে ক্লাউডে সিঙ্ক হয়
            </p>
          </div>
        </div>

        {currentUser ? (
          <div
            style={{
              padding: '12px',
              borderRadius: '12px',
              backgroundColor: 'var(--md-sys-color-surface)',
              border: '1px solid var(--md-sys-color-outline-variant)',
              fontSize: '12.5px',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
              <span style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>সংযুক্ত Google:</span>
              <strong style={{ color: 'var(--md-sys-color-primary)' }} className="truncate">
                {getCleanUserEmail(currentUser)}
              </strong>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
              <span style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>সিঙ্ক অবস্থা:</span>
              <span
                style={{
                  fontSize: '12px',
                  fontWeight: 700,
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
              </span>
            </div>

            <button
              type="button"
              className="md3-btn-outlined md3-btn-danger"
              style={{ marginTop: '4px', height: '40px', fontSize: '12.5px' }}
              onClick={onLogout}
            >
              🚪 লগআউট করুন
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={isLoggingIn}
            onClick={handleGoogleSignInClick}
            style={{
              width: '100%',
              height: '46px',
              borderRadius: '12px',
              border: '1.5px solid var(--md-sys-color-outline)',
              backgroundColor: 'var(--md-sys-color-surface)',
              color: 'var(--md-sys-color-on-surface)',
              fontSize: '13.5px',
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '10px',
              cursor: isLoggingIn ? 'wait' : 'pointer',
              boxShadow: 'var(--md-elevation-1)',
            }}
          >
            <svg width="20" height="20" viewBox="0 0 24 24">
              <path
                fill="#4285F4"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="#34A853"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="#FBBC05"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
              />
              <path
                fill="#EA4335"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
              />
            </svg>
            <span>{isLoggingIn ? 'অপেক্ষা করুন...' : 'Google দিয়ে লগইন করুন'}</span>
          </button>
        )}
      </div>

      {/* SECTION 2: Manual Backup Only (JSON Export & Import) */}
      <div className="md3-card" style={{ marginBottom: '16px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '12px' }}>
          <div
            style={{
              width: '36px',
              height: '36px',
              borderRadius: '10px',
              backgroundColor: 'var(--md-sys-color-secondary-container)',
              color: 'var(--md-sys-color-on-secondary-container)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="7 10 12 15 17 10" />
              <line x1="12" y1="15" x2="12" y2="3" />
            </svg>
          </div>
          <div>
            <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 700, color: 'var(--md-sys-color-on-surface)' }}>
              ম্যানুয়াল ব্যাকআপ
            </h3>
            <p style={{ margin: 0, fontSize: '12px', color: 'var(--md-sys-color-on-surface-variant)' }}>
              সংরক্ষিত গ্রাহক: <strong style={{ color: 'var(--md-sys-color-primary)' }}>{toBengaliNum(customers.length)}</strong> জন
            </p>
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '12px',
            backgroundColor: 'var(--md-sys-color-surface)',
            borderRadius: 'var(--md-shape-corner-md)',
            border: '1px solid var(--md-sys-color-outline-variant)',
            marginBottom: '14px',
            gap: '10px',
          }}
        >
          <div>
            <div style={{ fontSize: '13.5px', fontWeight: 700, color: 'var(--md-sys-color-on-surface)' }}>
              📁 ম্যানুয়াল ব্যাকআপ ফাইল (.json)
            </div>
            <div style={{ fontSize: '11.5px', color: 'var(--md-sys-color-on-surface-variant)' }}>
              ফোনে ব্যাকআপ ফাইল ডাউনলোড করে রাখুন
            </div>
          </div>
          <button
            type="button"
            className="md3-btn-filled"
            style={{ width: 'auto', padding: '8px 14px', fontSize: '12.5px', flexShrink: 0 }}
            onClick={handleExportJSON}
          >
            ডাউনলোড
          </button>
        </div>

        <h4 style={{ margin: '0 0 8px', fontSize: '13.5px', fontWeight: 700, color: 'var(--md-sys-color-on-surface)' }}>
          📥 ম্যানুয়াল ব্যাকআপ ফাইল ইমপোর্ট (.json)
        </h4>

        {!selectedFile ? (
          <div
            style={{
              border: '2px dashed var(--md-sys-color-outline)',
              borderRadius: 'var(--md-shape-corner-md)',
              padding: '18px 14px',
              textAlign: 'center',
              cursor: 'pointer',
              backgroundColor: isDragging ? 'var(--md-sys-color-primary-container)' : 'var(--md-sys-color-surface)',
              transition: 'all 0.2s',
            }}
            onClick={() => fileInputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              const file = e.dataTransfer.files?.[0];
              if (file) handleFile(file);
            }}
          >
            <div style={{ fontSize: '26px', marginBottom: '4px' }}>📂</div>
            <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--md-sys-color-on-surface)' }}>
              ব্যাকআপ ফাইল সিলেক্ট করুন (.json)
            </div>
          </div>
        ) : (
          <div
            style={{
              padding: '14px',
              backgroundColor: 'var(--md-sys-color-surface)',
              borderRadius: 'var(--md-shape-corner-md)',
              border: '1px solid var(--md-sys-color-outline-variant)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
              <div>
                <strong style={{ fontSize: '13.5px', color: 'var(--md-sys-color-on-surface)' }}>
                  {selectedFile.name}
                </strong>
                <span style={{ fontSize: '11.5px', color: 'var(--md-sys-color-on-surface-variant)', marginLeft: '8px' }}>
                  ({selectedFile.size})
                </span>
              </div>
              <button
                type="button"
                className="md3-btn-outlined"
                style={{ width: 'auto', padding: '3px 8px', fontSize: '11px' }}
                onClick={() => setSelectedFile(null)}
              >
                বাতিল
              </button>
            </div>

            <div
              style={{
                padding: '8px 12px',
                backgroundColor: 'var(--md-sys-color-primary-container)',
                borderRadius: '8px',
                fontSize: '12.5px',
                fontWeight: 600,
                color: 'var(--md-sys-color-on-primary-container)',
                marginBottom: '12px',
              }}
            >
              ✓ ফাইলে {toBengaliNum(selectedFile.customerList.length)} জন গ্রাহকের তথ্য পাওয়া গেছে।
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '14px' }}>
              <label
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '8px',
                  padding: '10px',
                  borderRadius: '8px',
                  border: '1.5px solid',
                  borderColor: mergeMode === 'merge' ? 'var(--md-sys-color-primary)' : 'var(--md-sys-color-outline-variant)',
                  backgroundColor: mergeMode === 'merge' ? 'var(--md-sys-color-primary-container)' : 'transparent',
                  cursor: 'pointer',
                  fontSize: '12.5px',
                }}
              >
                <input
                  type="radio"
                  name="settingsMergeMode"
                  value="merge"
                  checked={mergeMode === 'merge'}
                  onChange={() => setMergeMode('merge')}
                  style={{ marginTop: '3px' }}
                />
                <div>
                  <strong style={{ color: 'var(--md-sys-color-on-surface)' }}>🔄 স্মার্ট মার্জ (Merge)</strong>
                  <div style={{ fontSize: '11px', color: 'var(--md-sys-color-on-surface-variant)' }}>
                    বর্তমান তালিকার সাথে নতুনদের যোগ করবে, কোনো পূর্বের তথ্য মুছবে না।
                  </div>
                </div>
              </label>

              <label
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '8px',
                  padding: '10px',
                  borderRadius: '8px',
                  border: '1.5px solid',
                  borderColor: mergeMode === 'replace' ? 'var(--md-sys-color-error)' : 'var(--md-sys-color-outline-variant)',
                  backgroundColor: mergeMode === 'replace' ? 'var(--md-sys-color-error-container)' : 'transparent',
                  cursor: 'pointer',
                  fontSize: '12.5px',
                }}
              >
                <input
                  type="radio"
                  name="settingsMergeMode"
                  value="replace"
                  checked={mergeMode === 'replace'}
                  onChange={() => setMergeMode('replace')}
                  style={{ marginTop: '3px' }}
                />
                <div>
                  <strong style={{ color: 'var(--md-sys-color-error)' }}>⚠️ সম্পূর্ণ প্রতিস্থাপন (Replace All)</strong>
                  <div style={{ fontSize: '11px', color: 'var(--md-sys-color-on-surface-variant)' }}>
                    বর্তমান সকল তথ্য মুছে ব্যাকআপের তথ্য হুবহু সেট করবে।
                  </div>
                </div>
              </label>
            </div>

            <button
              type="button"
              className="md3-btn-filled"
              disabled={isImporting}
              onClick={executeImport}
            >
              {isImporting ? 'ইমপোর্ট হচ্ছে...' : 'ইমপোর্ট সম্পন্ন করুন'}
            </button>
          </div>
        )}
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json,text/plain"
          style={{ display: 'none' }}
          onChange={handleFileChange}
        />
      </div>

      {/* SECTION 3: APK Update */}
      <div className="md3-card" style={{ marginBottom: '16px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '12px' }}>
          <div
            style={{
              width: '44px',
              height: '44px',
              borderRadius: '12px',
              backgroundColor: '#FFFFFF',
              border: '1px solid var(--md-sys-color-outline-variant)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              boxShadow: 'var(--md-elevation-1)',
            }}
          >
            <img
              src="./icon.png"
              alt="APK Logo"
              style={{ width: '36px', height: '36px', objectFit: 'contain' }}
            />
          </div>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
              <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 700, color: 'var(--md-sys-color-on-surface)' }}>
                অ্যাপ ভার্সন ও আপডেট
              </h3>
              <span
                style={{
                  fontSize: '10.5px',
                  fontWeight: 700,
                  padding: '2px 8px',
                  borderRadius: '999px',
                  backgroundColor: updateInfo.hasUpdate
                    ? 'var(--md-sys-color-warning-container)'
                    : 'var(--md-sys-color-primary-container)',
                  color: updateInfo.hasUpdate
                    ? 'var(--md-sys-color-warning)'
                    : 'var(--md-sys-color-primary)',
                }}
              >
                v{toBengaliNum(updateInfo.currentVersion)}
              </span>
            </div>
            <p style={{ margin: '2px 0 0', fontSize: '12px', color: 'var(--md-sys-color-on-surface-variant)' }}>
              সর্বশেষ ভার্সন: v{toBengaliNum(updateInfo.latestVersion)}{' '}
              {updateInfo.hasUpdate ? '(নতুন আপডেট আছে!)' : '(আপ-টু-ডেট)'}
            </p>
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
            padding: '10px 12px',
            borderRadius: '12px',
            backgroundColor: 'var(--md-sys-color-surface)',
            border: '1px solid var(--md-sys-color-outline-variant)',
            marginBottom: '10px',
          }}
        >
          <div>
            <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--md-sys-color-on-surface)' }}>
              🔄 অটো-আপডেট সিস্টেম
            </div>
            <div style={{ fontSize: '11px', color: 'var(--md-sys-color-on-surface-variant)', marginTop: '2px' }}>
              {autoUpdateEnabled
                ? 'চালু আছে — নতুন আপডেট এলে স্বয়ংক্রিয়ভাবে জানাবে'
                : 'বন্ধ আছে — নিজে চেক না করলে আপডেট নোটিফিকেশন আসবে না'}
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={autoUpdateEnabled}
            onClick={() => onToggleAutoUpdate(!autoUpdateEnabled)}
            style={{
              padding: '6px 14px',
              borderRadius: '999px',
              border: '1.5px solid',
              borderColor: autoUpdateEnabled
                ? 'var(--md-sys-color-primary)'
                : 'var(--md-sys-color-outline)',
              backgroundColor: autoUpdateEnabled
                ? 'var(--md-sys-color-primary)'
                : 'var(--md-sys-color-surface-container)',
              color: autoUpdateEnabled ? 'var(--md-sys-color-on-primary)' : 'var(--md-sys-color-on-surface-variant)',
              fontSize: '12px',
              fontWeight: 700,
              cursor: 'pointer',
              whiteSpace: 'nowrap',
              flexShrink: 0,
            }}
          >
            {autoUpdateEnabled ? '✓ চালু আছে' : 'বন্ধ আছে'}
          </button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
          <button
            type="button"
            className="md3-btn-filled"
            style={{ padding: '10px 12px', fontSize: '12.5px' }}
            onClick={onOpenUpdateModal}
          >
            📲 {updateInfo.hasUpdate ? 'এখনই আপডেট করুন' : 'আপডেট ও পরিবর্তনসমূহ'}
          </button>

          <button
            type="button"
            className="md3-btn-tonal"
            style={{ padding: '10px 12px', fontSize: '12.5px' }}
            disabled={isCheckingUpdate}
            onClick={onCheckForUpdate}
          >
            {isCheckingUpdate ? 'চেক হচ্ছে...' : '🔄 আপডেট চেক করুন'}
          </button>
        </div>
      </div>

      {/* SECTION 4: Appearance */}
      <div className="md3-card">
        <h3 style={{ margin: '0 0 12px', fontSize: '16px', fontWeight: 700, color: 'var(--md-sys-color-on-surface)' }}>
          ⚙️ ডিসপ্লে সেটিংস
        </h3>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '12px',
            backgroundColor: 'var(--md-sys-color-surface)',
            borderRadius: 'var(--md-shape-corner-md)',
            border: '1px solid var(--md-sys-color-outline-variant)',
            marginBottom: '10px',
          }}
        >
          <div>
            <div style={{ fontSize: '13.5px', fontWeight: 700, color: 'var(--md-sys-color-on-surface)' }}>
              ডার্ক থিম (Dark Mode)
            </div>
            <div style={{ fontSize: '11.5px', color: 'var(--md-sys-color-on-surface-variant)' }}>
              রাতের বেলা চোখের সুরক্ষায় আরামদায়ক ডিসপ্লে
            </div>
          </div>
          <button
            type="button"
            className="md3-btn-tonal"
            style={{ width: 'auto', padding: '6px 14px', fontSize: '12px' }}
            onClick={onToggleTheme}
          >
            {themeMode === 'dark' ? '☀️ লাইট মোড' : '🌙 ডার্ক মোড'}
          </button>
        </div>

        <div
          style={{
            padding: '10px 14px',
            fontSize: '11.5px',
            color: 'var(--md-sys-color-on-surface-variant)',
            textAlign: 'center',
            lineHeight: 1.5,
          }}
        >
          বিদ্যুৎ বিল · ভার্সন {toBengaliNum(updateInfo.currentVersion)} (বিল্ড #{toBengaliNum(updateInfo.currentVersionCode)})
        </div>
      </div>
    </div>
  );
};
