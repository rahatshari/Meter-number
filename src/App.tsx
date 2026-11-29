import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  User,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signOut,
  onAuthStateChanged,
} from 'firebase/auth';
import {
  doc,
  collection,
  setDoc,
  deleteDoc,
  onSnapshot,
} from 'firebase/firestore';

import { auth, db, legacyDefaultDb, handleFirestoreError } from './firebase';
import { Customer, StatusFilter, NavTab, ThemeMode, OperationType } from './types';
import {
  getActiveBillCycleKey,
  isCustomerPaidThisMonth,
  toEnglishNum,
  toBengaliNum,
} from './utils/bengali';
import {
  PendingSyncItem,
  loadPendingSyncQueue,
  savePendingSyncQueue,
  enqueueSyncMutation,
  dequeueSyncMutation,
  reconcileCloudWithPendingQueue,
  setLastSyncTime,
} from './utils/offlineSync';
import {
  APP_VERSION,
  APP_VERSION_CODE,
  DEFAULT_APK_DOWNLOAD_URL,
  DEFAULT_RELEASE_PAGE_URL,
  AppUpdateInfo,
  checkForAppUpdate,
  isAutoUpdateEnabled,
  setAutoUpdateEnabled,
  isNativeAndroidApk,
  triggerApkUpdateDownload,
} from './utils/appUpdater';
import {
  recordSavedGmailAccount,
  hasNativeAndroidGooglePicker,
  signInWithNativeAndroidGoogle,
  getCleanUserEmail,
  getUserScopeKey,
  recordUserLinkedUid,
  mergeCustomerLists,
} from './utils/authHelpers';
import {
  sanitizeFirestoreDocId,
  buildUserCustomerPayload,
  normalizeDocToCustomer,
  hydrateAndUnifyGoogleAccountData,
} from './utils/accountUnifier';

import { TopAppBar } from './components/TopAppBar';
import { BottomNavBar } from './components/BottomNavBar';
import { DashboardView } from './components/DashboardView';
import { CustomersView } from './components/CustomersView';
import { DuesView } from './components/DuesView';
import { SettingsView } from './components/SettingsView';
import { CustomerModal } from './components/CustomerModal';
import { ActionModal } from './components/ActionModal';
import { ConfirmModal } from './components/ConfirmModal';
import { AuthModal } from './components/AuthModal';
import { AccountModal } from './components/AccountModal';
import { UpdateModal } from './components/UpdateModal';
import { Toast } from './components/Toast';

export const App: React.FC = () => {
  // Navigation & Theme
  const [currentTab, setCurrentTab] = useState<NavTab>('home');
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem('billAppTheme');
    if (saved === 'dark' || saved === 'light') return saved;
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      return 'dark';
    }
    return 'light';
  });

  // Live clock tick (every 60s & on tab focus) so 20-day due transitions update automatically
  const [nowTick, setNowTick] = useState<number>(() => Date.now());

  useEffect(() => {
    const interval = setInterval(() => setNowTick(Date.now()), 60_000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        setNowTick(Date.now());
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  // Apply dark class to document root
  useEffect(() => {
    if (themeMode === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    localStorage.setItem('billAppTheme', themeMode);
  }, [themeMode]);

  const toggleTheme = () => {
    setThemeMode((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  // Online / Offline Connectivity & Pending Sync Queue State
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [pendingQueue, setPendingQueue] = useState<PendingSyncItem[]>(() =>
    loadPendingSyncQueue()
  );
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const isFlushingRef = useRef<boolean>(false);

  // App Version & In-App APK Auto-Update State
  const [autoUpdateEnabled, setAutoUpdateEnabledState] = useState<boolean>(() =>
    isAutoUpdateEnabled()
  );
  const [updateInfo, setUpdateInfo] = useState<AppUpdateInfo>({
    currentVersion: APP_VERSION,
    currentVersionCode: APP_VERSION_CODE,
    latestVersion: APP_VERSION,
    latestVersionCode: APP_VERSION_CODE,
    hasUpdate: false,
    apkDownloadUrl: DEFAULT_APK_DOWNLOAD_URL,
    releasePageUrl: DEFAULT_RELEASE_PAGE_URL,
    releaseNotes:
      '• লাস্ট ডেটের ২০ দিন পর স্বয়ংক্রিয়ভাবে নতুন বকেয়া স্ট্যাটাস\n• Google অ্যাকাউন্টে ওয়েব ও APK একই ডেটা সিঙ্ক\n• সহজ ম্যানুয়াল ব্যাকআপ সুবিধা',
    publishedAt: new Date().toISOString(),
  });
  const [isCheckingUpdate, setIsCheckingUpdate] = useState<boolean>(false);
  const [isUpdateModalOpen, setIsUpdateModalOpen] = useState<boolean>(false);

  // Customers and user state
  const [customers, setCustomers] = useState<Customer[]>(() => {
    const saved = localStorage.getItem('billCustomers_guest') || localStorage.getItem('billCustomers');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed.map((c) => ({
            ...c,
            mobile: c.mobile || '',
            mother: c.mother || '',
            dueDate: c.dueDate || '',
            lastPaidMonth: c.lastPaidMonth || '',
          }));
        }
      } catch (e) {
        console.error('LocalStorage read error', e);
      }
    }
    return [];
  });
  const [currentUser, setCurrentUser] = useState<User | null>(null);

  // Search & Filters (for CustomersView)
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('All');
  const [dateFilter, setDateFilter] = useState('All');

  // Modal controls
  const [isCustomerModalOpen, setIsCustomerModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [selectedCustomerForAction, setSelectedCustomerForAction] = useState<Customer | null>(null);

  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false);
  const [confirmConfig, setConfirmConfig] = useState<{
    title: string;
    message: string;
    okText?: string;
    onOk: () => void;
  }>({ title: '', message: '', onOk: () => {} });

  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [isAccountModalOpen, setIsAccountModalOpen] = useState(false);

  // Toast / Snackbar
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isToastVisible, setIsToastVisible] = useState(false);
  const toastTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Live backup pulse state
  const [backupPulse, setBackupPulse] = useState(false);
  const [backupPulseText, setBackupPulseText] = useState('💾 লোকাল ব্যাকআপ হয়েছে');
  const backupTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setIsToastVisible(true);
    if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
    toastTimeoutRef.current = setTimeout(() => {
      setIsToastVisible(false);
    }, 3000);
  }, []);

  const notifyRealtimeBackup = useCallback(
    (customMessage?: string) => {
      setBackupPulse(true);
      const isCloudReady = isOnline && !!currentUser;
      setBackupPulseText(
        isCloudReady ? '☁️ ক্লাউডে সিঙ্ক হয়েছে' : '💾 অফলাইন ফোনে সংরক্ষিত'
      );

      if (backupTimerRef.current) clearTimeout(backupTimerRef.current);
      backupTimerRef.current = setTimeout(() => {
        setBackupPulse(false);
      }, 3000);

      const msg =
        customMessage ||
        (isCloudReady
          ? '☁️ ক্লাউডে সাথে সাথে সংরক্ষিত হয়েছে!'
          : '💾 অফলাইনে সংরক্ষিত! ইন্টারনেট পেলে স্বয়ংক্রিয় আপলোড হবে।');
      showToast(msg);
    },
    [isOnline, currentUser, showToast]
  );

  // User-scoped Local storage helpers
  const saveToLocalStorage = (list: Customer[], targetUser?: User | null) => {
    const u = targetUser !== undefined ? targetUser : currentUser;
    const scopeKey = getUserScopeKey(u);
    try {
      localStorage.setItem(`billCustomers_${scopeKey}`, JSON.stringify(list));
    } catch (e) {
      console.error('LocalStorage write error', e);
    }
  };

  const loadLocalData = (targetUser?: User | null): Customer[] => {
    const u = targetUser !== undefined ? targetUser : currentUser;
    const scopeKey = getUserScopeKey(u);
    const saved = localStorage.getItem(`billCustomers_${scopeKey}`);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed.map((c) => ({
            ...c,
            mobile: c.mobile || '',
            mother: c.mother || '',
            dueDate: c.dueDate || '',
            lastPaidMonth: c.lastPaidMonth || '',
          }));
        }
      } catch (e) {
        console.error('LocalStorage read error', e);
      }
    }
    if (scopeKey === 'guest') {
      const legacySaved = localStorage.getItem('billCustomers');
      if (legacySaved) {
        try {
          const parsed = JSON.parse(legacySaved);
          if (Array.isArray(parsed)) return parsed;
        } catch {
          // ignore
        }
      }
    }
    return [];
  };

  // Firestore operations (strictly scoped to the Google user's UID collection with safe doc IDs)
  const saveCustomerToFirestore = async (c: Customer, user: User) => {
    const custId = sanitizeFirestoreDocId(c.id);
    const targetUid = user.uid;
    const path = `users/${targetUid}/customers/${custId}`;
    try {
      const basePayload = buildUserCustomerPayload(c, targetUid);
      await setDoc(doc(db, 'users', targetUid, 'customers', custId), basePayload);

      // Best-effort mirror to legacy (default) DB on electric-20c05
      setDoc(doc(legacyDefaultDb, 'users', targetUid, 'customers', custId), basePayload).catch(
        () => {}
      );
    } catch (err) {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        throw err;
      }
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  };

  const deleteCustomerFromFirestore = async (id: string | number, user: User) => {
    const custId = sanitizeFirestoreDocId(id);
    const rawId = String(id);
    const targetUid = user.uid;
    const path = `users/${targetUid}/customers/${custId}`;
    try {
      await deleteDoc(doc(db, 'users', targetUid, 'customers', custId));
      if (rawId !== custId) {
        deleteDoc(doc(db, 'users', targetUid, 'customers', rawId)).catch(() => {});
      }
      deleteDoc(doc(legacyDefaultDb, 'users', targetUid, 'customers', custId)).catch(() => {});
    } catch (err) {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        throw err;
      }
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  };

  // Queue mutation helper (scoped by current user's namespace)
  const queueMutation = useCallback(
    (item: PendingSyncItem) => {
      const scopeKey = getUserScopeKey(currentUser);
      setPendingQueue((prev) => {
        const next = enqueueSyncMutation(prev, item);
        savePendingSyncQueue(next, scopeKey);
        return next;
      });
    },
    [currentUser]
  );

  // Automatic Offline Queue Flush when online and signed in
  const flushOfflineQueue = useCallback(
    async (user: User | null, online: boolean) => {
      if (!user || !online || isFlushingRef.current) return;
      const scopeKey = getUserScopeKey(user);
      const currentQueue = loadPendingSyncQueue(scopeKey);
      if (currentQueue.length === 0) return;

      isFlushingRef.current = true;
      setIsSyncing(true);

      let flushedCount = 0;
      let workingQueue = [...currentQueue];

      try {
        for (const item of currentQueue) {
          if (typeof navigator !== 'undefined' && !navigator.onLine) break;
          try {
            if (item.action === 'upsert' && item.customer) {
              await saveCustomerToFirestore(item.customer, user);
            } else if (item.action === 'delete') {
              await deleteCustomerFromFirestore(item.id, user);
            }
            workingQueue = dequeueSyncMutation(workingQueue, item.id, item.timestamp);
            savePendingSyncQueue(workingQueue, scopeKey);
            setPendingQueue(workingQueue);
            flushedCount++;
          } catch (err) {
            console.warn('Will retry offline sync item when connection stabilizes:', item.id, err);
          }
        }

        if (flushedCount > 0) {
          setLastSyncTime(new Date().toISOString());
        }
      } finally {
        isFlushingRef.current = false;
        setIsSyncing(false);
      }
    },
    []
  );

  // Monitor browser/device online & offline events
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      const scopeKey = getUserScopeKey(auth.currentUser);
      const q = loadPendingSyncQueue(scopeKey);
      if (q.length > 0 && auth.currentUser) {
        showToast('🌐 ইন্টারনেট সংযোগ পাওয়া গেছে! অফলাইন কাজ ক্লাউডে সিঙ্ক হচ্ছে...');
        flushOfflineQueue(auth.currentUser, true);
      } else {
        showToast('🌐 ইন্টারনেট সংযোগ পুনরায় চালু হয়েছে');
      }
    };

    const handleOffline = () => {
      setIsOnline(false);
      showToast('📴 অফলাইন মোড: ইন্টারনেট ছাড়াই অ্যাপ সচল আছে, সকল কাজ ফোনে সেভ হবে');
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [flushOfflineQueue, showToast]);

  // Always auto-flush pending queue whenever online + signed in
  useEffect(() => {
    if (isOnline && currentUser && pendingQueue.length > 0) {
      flushOfflineQueue(currentUser, isOnline);
    }
  }, [isOnline, currentUser, pendingQueue.length, flushOfflineQueue]);

  const handleToggleAutoUpdate = useCallback(
    (enabled: boolean) => {
      setAutoUpdateEnabled(enabled);
      setAutoUpdateEnabledState(enabled);
      showToast(
        enabled
          ? '✓ অটো-আপডেট চালু করা হয়েছে'
          : '📴 অটো-আপডেট বন্ধ করা হয়েছে'
      );
    },
    [showToast]
  );

  // Automatic In-App APK Update Check
  const handleCheckForUpdate = useCallback(
    async (silent: boolean = false) => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        if (!silent) {
          showToast('📴 অফলাইনে আপডেট চেক করা সম্ভব নয়। ইন্টারনেট সংযোগ চালু করুন।');
        }
        return;
      }

      setIsCheckingUpdate(true);
      try {
        const info = await checkForAppUpdate(APP_VERSION, APP_VERSION_CODE);
        setUpdateInfo(info);
        if (info.hasUpdate) {
          showToast(`🎉 অ্যাপের নতুন আপডেট (v${toBengaliNum(info.latestVersion)}) এসেছে!`);
          setIsUpdateModalOpen(true);
          if (silent && isAutoUpdateEnabled() && isNativeAndroidApk()) {
            triggerApkUpdateDownload(info.apkDownloadUrl);
          }
        } else if (!silent) {
          showToast(`✓ আপনার অ্যাপটি সর্বশেষ ভার্সনে (v${toBengaliNum(info.currentVersion)}) আছে!`);
        }
      } finally {
        setIsCheckingUpdate(false);
      }
    },
    [showToast]
  );

  useEffect(() => {
    if (isOnline && autoUpdateEnabled) {
      handleCheckForUpdate(true);
    }
  }, [isOnline, autoUpdateEnabled, handleCheckForUpdate]);

  // Complete any redirect-based Google sign-in on mobile browsers
  useEffect(() => {
    getRedirectResult(auth)
      .then((res) => {
        if (res?.user?.email) {
          recordSavedGmailAccount(res.user.email);
          recordUserLinkedUid(res.user.email, res.user.uid);
          showToast('✓ আপনার Google অ্যাকাউন্ট সফলভাবে সংযুক্ত হয়েছে!');
        }
      })
      .catch(() => {});
  }, [showToast]);

  // Auth observer and real-time Firestore listener on `users/{user.uid}/customers`
  useEffect(() => {
    let unsubscribeCustomers: (() => void) | null = null;
    let isSessionCancelled = false;

    const unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
      isSessionCancelled = false;
      setCurrentUser(user);

      if (unsubscribeCustomers) {
        unsubscribeCustomers();
        unsubscribeCustomers = null;
      }

      if (user) {
        const cleanEmail = getCleanUserEmail(user);
        const scopeKey = getUserScopeKey(user);

        if (cleanEmail) {
          recordSavedGmailAccount(cleanEmail);
          recordUserLinkedUid(cleanEmail, user.uid);
        }

        let userLocalData = loadLocalData(user);
        // Preserve any customers added in guest mode before first sign-in on this device
        const guestData = loadLocalData(null);
        if (userLocalData.length === 0 && guestData.length > 0) {
          userLocalData = mergeCustomerLists(userLocalData, guestData);
          saveToLocalStorage(userLocalData, user);
          try {
            localStorage.removeItem('billCustomers_guest');
            localStorage.removeItem('billCustomers');
          } catch {
            // ignore
          }
        }

        const userQueue = loadPendingSyncQueue(scopeKey);
        setCustomers(userLocalData);
        setPendingQueue(userQueue);

        const attachUserSnapshot = () => {
          if (unsubscribeCustomers) {
            unsubscribeCustomers();
            unsubscribeCustomers = null;
          }
          const targetRef = collection(db, 'users', user.uid, 'customers');

          unsubscribeCustomers = onSnapshot(
            targetRef,
            (snapshot) => {
              const cloudCustomers: Customer[] = [];
              snapshot.forEach((docSnap) => {
                const cust = normalizeDocToCustomer(
                  docSnap.data() as Record<string, any>,
                  docSnap.id,
                  user.uid
                );
                if (cust) {
                  cloudCustomers.push(cust);
                }
              });

              const localList = loadLocalData(user);
              const currentQueue = loadPendingSyncQueue(scopeKey);

              if (cloudCustomers.length > 0 || currentQueue.length > 0) {
                const reconciled = reconcileCloudWithPendingQueue(
                  cloudCustomers,
                  localList,
                  currentQueue
                );
                setCustomers(reconciled);
                saveToLocalStorage(reconciled, user);
              } else if (localList.length > 0) {
                setCustomers(localList);
              } else {
                setCustomers([]);
                saveToLocalStorage([], user);
              }
            },
            (error) => {
              if (typeof navigator !== 'undefined' && !navigator.onLine) {
                return;
              }
              console.warn('Firestore snapshot error on users bucket:', error);
            }
          );
        };

        if (typeof navigator === 'undefined' || navigator.onLine) {
          setIsSyncing(true);
          try {
            await flushOfflineQueue(user, true);
            const unified = await hydrateAndUnifyGoogleAccountData(
              db,
              legacyDefaultDb,
              user,
              userLocalData
            );
            if (isSessionCancelled || auth.currentUser?.uid !== user.uid) return;

            if (unified.length > 0) {
              setCustomers(unified);
              saveToLocalStorage(unified, user);
            }
            setLastSyncTime(new Date().toISOString());
          } catch (err) {
            console.warn('Initial cloud hydration fallback:', err);
          } finally {
            if (!isSessionCancelled) {
              setIsSyncing(false);
            }
          }
        }

        if (!isSessionCancelled && auth.currentUser?.uid === user.uid) {
          attachUserSnapshot();
        }
      } else {
        const local = loadLocalData(null);
        setCustomers(local);
        setPendingQueue(loadPendingSyncQueue('guest'));
      }
    });

    return () => {
      isSessionCancelled = true;
      unsubscribeAuth();
      if (unsubscribeCustomers) unsubscribeCustomers();
    };
  }, [flushOfflineQueue]);

  // Filtered customers for CustomersView (recomputed automatically on nowTick)
  const filteredCustomers = useMemo(() => {
    const now = new Date(nowTick);
    const queryStr = searchQuery.toLowerCase().trim();
    return customers.filter((c) => {
      const isPaid = isCustomerPaidThisMonth(c, now);

      const matchSearch =
        !queryStr ||
        (c.name || '').toLowerCase().includes(queryStr) ||
        (c.mobile || '').toLowerCase().includes(queryStr) ||
        (c.sms || '').toLowerCase().includes(queryStr) ||
        (c.father || '').toLowerCase().includes(queryStr) ||
        (c.address || '').toLowerCase().includes(queryStr);

      const matchDate =
        dateFilter === 'All' || toEnglishNum(String(c.dueDate || '')).trim() === String(dateFilter);

      let matchStatus = true;
      if (statusFilter === 'Paid') matchStatus = isPaid;
      if (statusFilter === 'Unpaid') matchStatus = !isPaid;

      return matchSearch && matchDate && matchStatus;
    });
  }, [customers, searchQuery, dateFilter, statusFilter, nowTick]);

  // Unique due dates for dropdown
  const availableDates = useMemo(() => {
    const dateSet = new Set<number>();
    customers.forEach((c) => {
      if (c.dueDate) {
        const norm = parseInt(toEnglishNum(String(c.dueDate)).trim(), 10);
        if (!isNaN(norm) && norm >= 1 && norm <= 31) {
          dateSet.add(norm);
        }
      }
    });
    return Array.from(dateSet).sort((a, b) => a - b);
  }, [customers]);

  // Unpaid count (recomputed automatically on nowTick)
  const unpaidCount = useMemo(() => {
    const now = new Date(nowTick);
    return customers.filter((c) => !isCustomerPaidThisMonth(c, now)).length;
  }, [customers, nowTick]);

  // Copy helper
  const handleCopyText = (text: string, label: string) => {
    if (!text) {
      showToast('কোনো নম্বর নেই');
      return;
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard
        .writeText(text)
        .then(() => showToast(`${label} কপি হয়েছে!`))
        .catch(() => fallbackCopy(text, label));
    } else {
      fallbackCopy(text, label);
    }
  };

  const fallbackCopy = (text: string, label: string) => {
    const temp = document.createElement('input');
    temp.value = text;
    document.body.appendChild(temp);
    temp.select();
    temp.setSelectionRange(0, 99999);
    try {
      document.execCommand('copy');
      showToast(`${label} কপি হয়েছে!`);
    } catch {
      showToast('কপি করা সম্ভব হয়নি!');
    }
    document.body.removeChild(temp);
  };

  // Customer Save (Add / Edit) — 100% Offline-First + Auto Sync Queue
  const handleSaveCustomer = (customer: Customer, isEdit: boolean) => {
    let nextList: Customer[];
    if (isEdit) {
      nextList = customers.map((c) => (String(c.id) === String(customer.id) ? customer : c));
    } else {
      nextList = [customer, ...customers];
    }

    setCustomers(nextList);
    saveToLocalStorage(nextList);

    queueMutation({
      id: String(customer.id),
      action: 'upsert',
      customer,
      timestamp: Date.now(),
    });

    notifyRealtimeBackup(
      isEdit
        ? isOnline
          ? '✅ গ্রাহকের তথ্য সফলভাবে আপডেট হয়েছে!'
          : '💾 অফলাইনে আপডেট সংরক্ষিত! নেট পেলে স্বয়ংক্রিয় আপলোড হবে।'
        : isOnline
        ? '✅ নতুন গ্রাহক সফলভাবে অ্যাড হয়েছে!'
        : '💾 অফলাইনে নতুন গ্রাহক সংরক্ষিত! নেট পেলে স্বয়ংক্রিয় আপলোড হবে।'
    );
  };

  // Payment Toggle — Uses 20-day post-dueDate billing cycle
  const handleTogglePayment = (c: Customer) => {
    const now = new Date();
    const activeCycleKey = getActiveBillCycleKey(c.dueDate, now);
    const isNowPaid = !isCustomerPaidThisMonth(c, now);
    const updated: Customer = {
      ...c,
      lastPaidMonth: isNowPaid ? activeCycleKey : '',
    };

    const nextList = customers.map((item) => (String(item.id) === String(c.id) ? updated : item));
    setCustomers(nextList);
    saveToLocalStorage(nextList);

    queueMutation({
      id: String(updated.id),
      action: 'upsert',
      customer: updated,
      timestamp: Date.now(),
    });

    notifyRealtimeBackup(
      isNowPaid
        ? '✅ বিল পরিশোধিত! লাস্ট ডেটের ২০ দিন পর আবার নতুন বকেয়া উঠবে।'
        : 'বিল বকেয়া হিসেবে মার্ক করা হয়েছে!'
    );
  };

  // Delete Customer — 100% Offline-First + Auto Sync Queue
  const handleDeleteCustomer = (c: Customer) => {
    setConfirmConfig({
      title: 'গ্রাহকের তথ্য মুছুন',
      message: `আপনি কি নিশ্চিতভাবে '${c.name}'-এর তথ্য মুছে ফেলতে চান?`,
      okText: 'মুছে ফেলুন',
      onOk: () => {
        const nextList = customers.filter((item) => String(item.id) !== String(c.id));
        setCustomers(nextList);
        saveToLocalStorage(nextList);

        queueMutation({
          id: String(c.id),
          action: 'delete',
          timestamp: Date.now(),
        });

        notifyRealtimeBackup('🗑️ গ্রাহকের তথ্য মুছে ফেলা হয়েছে!');
      },
    });
    setIsConfirmModalOpen(true);
  };

  // Import customers from Manual Backup (.json)
  const handleImportCustomers = async (importedList: Customer[], mode: 'merge' | 'replace') => {
    let nextList: Customer[];
    let removedIds: string[] = [];

    if (mode === 'replace') {
      const importedIdSet = new Set(importedList.map((c) => sanitizeFirestoreDocId(c.id)));
      removedIds = customers
        .filter((oldC) => !importedIdSet.has(sanitizeFirestoreDocId(oldC.id)))
        .map((oldC) => String(oldC.id));
      nextList = importedList;
    } else {
      nextList = mergeCustomerLists(customers, importedList);
    }

    setCustomers(nextList);
    saveToLocalStorage(nextList);

    const nowTs = Date.now();
    setPendingQueue((prev) => {
      let updatedQueue = [...prev];
      for (const delId of removedIds) {
        updatedQueue = enqueueSyncMutation(updatedQueue, {
          id: delId,
          action: 'delete',
          timestamp: nowTs,
        });
      }
      for (const c of nextList) {
        updatedQueue = enqueueSyncMutation(updatedQueue, {
          id: String(c.id),
          action: 'upsert',
          customer: c,
          timestamp: nowTs,
        });
      }
      savePendingSyncQueue(updatedQueue, getUserScopeKey(currentUser));
      return updatedQueue;
    });

    if (currentUser && isOnline) {
      await flushOfflineQueue(currentUser, true);
      notifyRealtimeBackup('✅ ম্যানুয়াল ব্যাকআপ সফলভাবে ইমপোর্ট ও সিঙ্ক হয়েছে!');
    } else {
      notifyRealtimeBackup('✅ অফলাইনে ব্যাকআপ ইমপোর্ট সম্পন্ন হয়েছে!');
    }
  };

  // Single Unified Google Login (Works identically on Android APK & Web with exact same UID)
  const handleGoogleLogin = async () => {
    try {
      // 1. Inside the installed Android APK: Native GoogleSignInClient -> real ID Token -> Firebase GoogleAuthProvider
      if (hasNativeAndroidGooglePicker()) {
        const res = await signInWithNativeAndroidGoogle(auth);
        showToast(`✓ ${res.resolvedEmail || 'Google অ্যাকাউন্ট'} সফলভাবে সংযুক্ত হয়েছে!`);
        return;
      }

      // 2. Desktop / Mobile Web Browser: Google Sign-In Popup (with Redirect fallback if popup blocked)
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      try {
        const res = await signInWithPopup(auth, provider);
        if (res.user?.email) {
          recordSavedGmailAccount(res.user.email);
          recordUserLinkedUid(res.user.email, res.user.uid);
        }
        showToast('✓ আপনার Google অ্যাকাউন্ট সফলভাবে সংযুক্ত হয়েছে!');
      } catch (popupErr: any) {
        const pCode = popupErr?.code || '';
        if (
          pCode === 'auth/popup-blocked' ||
          pCode === 'auth/operation-not-supported-in-this-environment'
        ) {
          await signInWithRedirect(auth, provider);
          return;
        }
        throw popupErr;
      }
    } catch (error: any) {
      const code = error?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        showToast('লগইন উইন্ডো বন্ধ করা হয়েছে');
      } else {
        showToast('Google লগইন সম্পন্ন হয়নি, আবার চেষ্টা করুন');
      }
      throw error;
    }
  };

  const handleLogout = async () => {
    try {
      setCustomers([]);
      setPendingQueue([]);
      await signOut(auth);
      showToast('লগআউট করা হয়েছে');
    } catch {
      showToast('লগআউটে সমস্যা হয়েছে');
    }
  };

  const handleShowConfirm = (title: string, message: string, okText: string, onOk: () => void) => {
    setConfirmConfig({ title, message, okText, onOk });
    setIsConfirmModalOpen(true);
  };

  return (
    <div className="app-viewport-container">
      <TopAppBar
        currentUser={currentUser}
        themeMode={themeMode}
        isOnline={isOnline}
        pendingSyncCount={pendingQueue.length}
        isSyncing={isSyncing}
        hasUpdate={updateInfo.hasUpdate}
        appVersion={updateInfo.currentVersion}
        onToggleTheme={toggleTheme}
        onOpenAccount={() => {
          if (currentUser) {
            setIsAccountModalOpen(true);
          } else {
            setIsAuthModalOpen(true);
          }
        }}
        onSearchClick={() => {
          setCurrentTab('customers');
        }}
        onOpenUpdateModal={() => setIsUpdateModalOpen(true)}
      />

      <main style={{ padding: '14px 16px', flex: 1 }}>
        {currentTab === 'home' && (
          <DashboardView
            customers={customers}
            onNavigateToTab={(tab) => setCurrentTab(tab)}
            onAddCustomer={() => {
              setEditingCustomer(null);
              setIsCustomerModalOpen(true);
            }}
            onSelectCustomer={(c) => setSelectedCustomerForAction(c)}
            onCopyText={handleCopyText}
            backupPulse={backupPulse}
            backupPulseText={backupPulseText}
            isOnline={isOnline}
            pendingSyncCount={pendingQueue.length}
            isSyncing={isSyncing}
            updateInfo={updateInfo}
            onOpenUpdateModal={() => setIsUpdateModalOpen(true)}
          />
        )}

        {currentTab === 'customers' && (
          <CustomersView
            customers={customers}
            filteredCustomers={filteredCustomers}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            statusFilter={statusFilter}
            onStatusFilterChange={setStatusFilter}
            dateFilter={dateFilter}
            onDateFilterChange={setDateFilter}
            availableDates={availableDates}
            onSelectCustomer={(c) => setSelectedCustomerForAction(c)}
            onCopyText={handleCopyText}
            onAddCustomer={() => {
              setEditingCustomer(null);
              setIsCustomerModalOpen(true);
            }}
          />
        )}

        {currentTab === 'dues' && (
          <DuesView
            customers={customers}
            onSelectCustomer={(c) => setSelectedCustomerForAction(c)}
            onCopyText={handleCopyText}
            onShowToast={showToast}
            availableDates={availableDates}
          />
        )}

        {currentTab === 'settings' && (
          <SettingsView
            currentUser={currentUser}
            themeMode={themeMode}
            pendingSyncCount={pendingQueue.length}
            isSyncing={isSyncing}
            updateInfo={updateInfo}
            isCheckingUpdate={isCheckingUpdate}
            autoUpdateEnabled={autoUpdateEnabled}
            onToggleAutoUpdate={handleToggleAutoUpdate}
            onToggleTheme={toggleTheme}
            onCheckForUpdate={() => handleCheckForUpdate(false)}
            onOpenUpdateModal={() => setIsUpdateModalOpen(true)}
            onGoogleLogin={handleGoogleLogin}
            onLogout={handleLogout}
            customers={customers}
            onImportCustomers={handleImportCustomers}
            onShowToast={showToast}
            onShowConfirm={handleShowConfirm}
          />
        )}
      </main>

      {currentTab !== 'settings' && (
        <button
          type="button"
          className="md3-fab"
          onClick={() => {
            setEditingCustomer(null);
            setIsCustomerModalOpen(true);
          }}
          title="নতুন গ্রাহক যোগ করুন"
          aria-label="নতুন গ্রাহক যোগ করুন"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" width="24" height="24">
            <line x1="12" y1="5" x2="12" y2="19" />
            <line x1="5" y1="12" x2="19" y2="12" />
          </svg>
        </button>
      )}

      <BottomNavBar
        currentTab={currentTab}
        onTabChange={(tab) => setCurrentTab(tab)}
        unpaidCount={unpaidCount}
      />

      <CustomerModal
        isOpen={isCustomerModalOpen}
        onClose={() => setIsCustomerModalOpen(false)}
        editingCustomer={editingCustomer}
        existingCustomers={customers}
        onSave={handleSaveCustomer}
        onShowToast={showToast}
      />

      <ActionModal
        customer={selectedCustomerForAction}
        onClose={() => setSelectedCustomerForAction(null)}
        onTogglePayment={handleTogglePayment}
        onEdit={(c) => {
          setEditingCustomer(c);
          setIsCustomerModalOpen(true);
        }}
        onDelete={handleDeleteCustomer}
      />

      <ConfirmModal
        isOpen={isConfirmModalOpen}
        title={confirmConfig.title}
        message={confirmConfig.message}
        okText={confirmConfig.okText}
        onOk={confirmConfig.onOk}
        onCancel={() => setIsConfirmModalOpen(false)}
      />

      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
        onGoogleLogin={handleGoogleLogin}
      />

      <AccountModal
        isOpen={isAccountModalOpen}
        onClose={() => setIsAccountModalOpen(false)}
        currentUser={currentUser}
        customers={customers}
        pendingSyncCount={pendingQueue.length}
        isSyncing={isSyncing}
        onLogout={handleLogout}
      />

      <UpdateModal
        isOpen={isUpdateModalOpen}
        onClose={() => setIsUpdateModalOpen(false)}
        updateInfo={updateInfo}
        isChecking={isCheckingUpdate}
        autoUpdateEnabled={autoUpdateEnabled}
        onToggleAutoUpdate={handleToggleAutoUpdate}
        onCheckAgain={() => handleCheckForUpdate(false)}
        onShowToast={showToast}
      />

      <Toast message={toastMessage} isVisible={isToastVisible} />
    </div>
  );
};
