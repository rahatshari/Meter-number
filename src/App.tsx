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
  loadDeletedTombstones,
  recordCustomerDeletedTombstone,
  clearCustomerDeletedTombstone,
  isCustomerTombstoned,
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
  purgeCustomerEverywhereInCloud,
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
      '• Material You আধুনিক বড় ও স্পষ্ট নতুন ডিজাইন\n• গ্রাহক ডিলিট বাগ স্থায়ীভাবে সমাধান\n• নতুন আধুনিক APK লোগো ও দ্রুত সিঙ্ক বাটন',
    publishedAt: new Date().toISOString(),
  });
  const [isCheckingUpdate, setIsCheckingUpdate] = useState<boolean>(false);
  const [isUpdateModalOpen, setIsUpdateModalOpen] = useState<boolean>(false);

  // Customers and user state
  const [customers, setCustomers] = useState<Customer[]>(() => {
    const tombstones = loadDeletedTombstones('guest');
    const saved = localStorage.getItem('billCustomers_guest') || localStorage.getItem('billCustomers');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed
            .map((c) => ({
              ...c,
              id: String(c.id),
              mobile: c.mobile || '',
              mother: c.mother || '',
              dueDate: c.dueDate || '',
              lastPaidMonth: c.lastPaidMonth || '',
            }))
            .filter((c) => !isCustomerTombstoned(c, tombstones));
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

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setIsToastVisible(true);
    if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
    toastTimeoutRef.current = setTimeout(() => {
      setIsToastVisible(false);
    }, 3000);
  }, []);

  // User-scoped Local storage helpers
  const saveToLocalStorage = useCallback(
    (list: Customer[], targetUser?: User | null) => {
      const u = targetUser !== undefined ? targetUser : auth.currentUser || currentUser;
      const scopeKey = getUserScopeKey(u);
      try {
        localStorage.setItem(`billCustomers_${scopeKey}`, JSON.stringify(list));
      } catch (e) {
        console.error('LocalStorage write error', e);
      }
    },
    [currentUser]
  );

  const loadLocalData = useCallback(
    (targetUser?: User | null): Customer[] => {
      const u = targetUser !== undefined ? targetUser : auth.currentUser || currentUser;
      const scopeKey = getUserScopeKey(u);
      const tombstones = loadDeletedTombstones(scopeKey);
      const saved = localStorage.getItem(`billCustomers_${scopeKey}`);
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) {
            return parsed
              .map((c) => ({
                ...c,
                id: String(c.id),
                mobile: c.mobile || '',
                mother: c.mother || '',
                dueDate: c.dueDate || '',
                lastPaidMonth: c.lastPaidMonth || '',
              }))
              .filter((c) => !isCustomerTombstoned(c, tombstones));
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
            if (Array.isArray(parsed)) {
              return parsed
                .map((c) => ({ ...c, id: String(c.id) }))
                .filter((c) => !isCustomerTombstoned(c, tombstones));
            }
          } catch {
            // ignore
          }
        }
      }
      return [];
    },
    [currentUser]
  );

  // Firestore operations (strictly scoped to the Google user's UID collection with exact safe doc IDs)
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

  // Synchronous queue persistence + React state update
  const queueMutation = useCallback((item: PendingSyncItem) => {
    const activeUser = auth.currentUser;
    const scopeKey = getUserScopeKey(activeUser);
    const existing = loadPendingSyncQueue(scopeKey);
    const next = enqueueSyncMutation(existing, item);
    savePendingSyncQueue(next, scopeKey);
    setPendingQueue(next);
  }, []);

  // Automatic Offline Queue Flush when online and signed in
  const flushOfflineQueue = useCallback(async (user: User | null, online: boolean) => {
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
            await purgeCustomerEverywhereInCloud(db, legacyDefaultDb, user, item.id, item.sms);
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
  }, []);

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
        showToast('🌐 ইন্টারনেট সংযোগ চালু হয়েছে');
      }
    };

    const handleOffline = () => {
      setIsOnline(false);
      showToast('📴 অফলাইন মোড: সকল কাজ ফোনে সেভ হবে');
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

  // TopAppBar Online / Offline Sync Button Handler
  const handleSyncButtonClick = useCallback(async () => {
    if (!isOnline) {
      showToast(
        pendingQueue.length > 0
          ? `📴 অফলাইন মোড: ${toBengaliNum(pendingQueue.length)}টি পরিবর্তন ফোনে সংরক্ষিত আছে`
          : '📴 অফলাইন মোড সচল — সকল তথ্য ফোনে সংরক্ষিত আছে'
      );
      return;
    }

    if (!currentUser) {
      setIsAuthModalOpen(true);
      return;
    }

    setIsSyncing(true);
    try {
      await flushOfflineQueue(currentUser, true);
      const currentLocal = loadLocalData(currentUser);
      const unified = await hydrateAndUnifyGoogleAccountData(
        db,
        legacyDefaultDb,
        currentUser,
        currentLocal
      );
      setCustomers(unified);
      saveToLocalStorage(unified, currentUser);
      setLastSyncTime(new Date().toISOString());
      showToast('☁️ অনলাইন সিঙ্ক সফলভাবে সম্পন্ন হয়েছে!');
    } catch {
      showToast('সিঙ্ক করতে সমস্যা হয়েছে, আবার চেষ্টা করুন');
    } finally {
      setIsSyncing(false);
    }
  }, [isOnline, pendingQueue.length, currentUser, flushOfflineQueue, loadLocalData, saveToLocalStorage, showToast]);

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
              const tombstones = loadDeletedTombstones(scopeKey);
              const cloudCustomers: Customer[] = [];
              snapshot.forEach((docSnap) => {
                const cust = normalizeDocToCustomer(
                  docSnap.data() as Record<string, any>,
                  docSnap.id,
                  user.uid
                );
                if (cust) {
                  if (isCustomerTombstoned(cust, tombstones)) {
                    purgeCustomerEverywhereInCloud(
                      db,
                      legacyDefaultDb,
                      user,
                      docSnap.id,
                      cust.sms
                    ).catch(() => {});
                  } else {
                    cloudCustomers.push(cust);
                  }
                }
              });

              const localList = loadLocalData(user);
              const currentQueue = loadPendingSyncQueue(scopeKey);

              if (cloudCustomers.length > 0 || currentQueue.length > 0) {
                const reconciled = reconcileCloudWithPendingQueue(
                  cloudCustomers,
                  localList,
                  currentQueue,
                  tombstones
                );
                setCustomers(reconciled);
                saveToLocalStorage(reconciled, user);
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

            setCustomers(unified);
            saveToLocalStorage(unified, user);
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
  }, [flushOfflineQueue, loadLocalData, saveToLocalStorage]);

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

  // Customer Save (Add / Edit) — Clears any prior delete tombstone and syncs
  const handleSaveCustomer = (customer: Customer, isEdit: boolean) => {
    const normalizedCustomer: Customer = {
      ...customer,
      id: sanitizeFirestoreDocId(customer.id),
    };
    const scopeKey = getUserScopeKey(auth.currentUser || currentUser);
    clearCustomerDeletedTombstone(normalizedCustomer.id, normalizedCustomer.sms, scopeKey);

    setCustomers((prev) => {
      const nextList = isEdit
        ? prev.map((c) =>
            String(c.id) === String(customer.id) ||
            sanitizeFirestoreDocId(c.id) === normalizedCustomer.id
              ? normalizedCustomer
              : c
          )
        : [normalizedCustomer, ...prev];
      saveToLocalStorage(nextList);
      return nextList;
    });

    queueMutation({
      id: String(normalizedCustomer.id),
      action: 'upsert',
      customer: normalizedCustomer,
      timestamp: Date.now(),
    });

    showToast(
      isEdit
        ? '✅ গ্রাহকের তথ্য সফলভাবে আপডেট হয়েছে!'
        : '✅ নতুন গ্রাহক সফলভাবে যোগ হয়েছে!'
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

    setCustomers((prev) => {
      const nextList = prev.map((item) =>
        String(item.id) === String(c.id) ||
        sanitizeFirestoreDocId(item.id) === sanitizeFirestoreDocId(c.id)
          ? updated
          : item
      );
      saveToLocalStorage(nextList);
      return nextList;
    });

    queueMutation({
      id: String(updated.id),
      action: 'upsert',
      customer: updated,
      timestamp: Date.now(),
    });

    showToast(
      isNowPaid
        ? '✅ বিল পরিশোধিত মার্ক করা হয়েছে!'
        : '↩️ বিল বকেয়া হিসেবে মার্ক করা হয়েছে!'
    );
  };

  // Delete Customer — Permanently removes locally, records tombstone, and purges across all Firestore buckets
  const handleDeleteCustomer = (c: Customer) => {
    setConfirmConfig({
      title: 'গ্রাহকের তথ্য মুছুন',
      message: `আপনি কি নিশ্চিতভাবে '${c.name}'-এর তথ্য মুছে ফেলতে চান?`,
      okText: 'মুছে ফেলুন',
      onOk: () => {
        const activeUser = auth.currentUser || currentUser;
        const scopeKey = getUserScopeKey(activeUser);
        const targetRawId = String(c.id);
        const targetSafeId = sanitizeFirestoreDocId(c.id);
        const targetSms = String(c.sms || '').trim();

        // 1. Record permanent tombstone so cloud/vault snapshots never resurrect this customer
        recordCustomerDeletedTombstone(targetRawId, targetSms, scopeKey);

        // 2. Functional state update (never stale!)
        setCustomers((prev) => {
          const nextList = prev.filter((item) => {
            if (String(item.id) === targetRawId) return false;
            if (sanitizeFirestoreDocId(item.id) === targetSafeId) return false;
            if (targetSms && String(item.sms || '').trim() === targetSms) return false;
            return true;
          });
          saveToLocalStorage(nextList, activeUser);
          return nextList;
        });

        // 3. Queue delete mutation for offline durability AND execute immediately if online
        const deleteTs = Date.now();
        queueMutation({
          id: targetRawId,
          action: 'delete',
          sms: targetSms,
          timestamp: deleteTs,
        });

        if (activeUser && (typeof navigator === 'undefined' || navigator.onLine)) {
          purgeCustomerEverywhereInCloud(
            db,
            legacyDefaultDb,
            activeUser,
            targetRawId,
            targetSms
          )
            .then(() => {
              const q = loadPendingSyncQueue(scopeKey);
              const updatedQ = dequeueSyncMutation(q, targetRawId, deleteTs);
              savePendingSyncQueue(updatedQ, scopeKey);
              setPendingQueue(updatedQ);
            })
            .catch(() => {});
        }

        showToast('🗑️ গ্রাহকের তথ্য সফলভাবে মুছে ফেলা হয়েছে!');
      },
    });
    setIsConfirmModalOpen(true);
  };

  // Import customers from Manual Backup (.json)
  const handleImportCustomers = async (importedList: Customer[], mode: 'merge' | 'replace') => {
    const activeUser = auth.currentUser || currentUser;
    const scopeKey = getUserScopeKey(activeUser);
    const sanitizedImports = importedList.map((c) => ({
      ...c,
      id: sanitizeFirestoreDocId(c.id),
    }));

    for (const ic of sanitizedImports) {
      clearCustomerDeletedTombstone(ic.id, ic.sms, scopeKey);
    }

    let nextList: Customer[];
    let removedItems: Customer[] = [];

    if (mode === 'replace') {
      const importedIdSet = new Set(sanitizedImports.map((c) => sanitizeFirestoreDocId(c.id)));
      removedItems = customers.filter(
        (oldC) => !importedIdSet.has(sanitizeFirestoreDocId(oldC.id))
      );
      for (const rem of removedItems) {
        recordCustomerDeletedTombstone(rem.id, rem.sms, scopeKey);
      }
      nextList = sanitizedImports;
    } else {
      nextList = mergeCustomerLists(customers, sanitizedImports);
    }

    setCustomers(nextList);
    saveToLocalStorage(nextList, activeUser);

    const nowTs = Date.now();
    let updatedQueue = loadPendingSyncQueue(scopeKey);
    for (const rem of removedItems) {
      updatedQueue = enqueueSyncMutation(updatedQueue, {
        id: String(rem.id),
        action: 'delete',
        sms: rem.sms,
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
    savePendingSyncQueue(updatedQueue, scopeKey);
    setPendingQueue(updatedQueue);

    if (activeUser && isOnline) {
      await flushOfflineQueue(activeUser, true);
      showToast('✅ ম্যানুয়াল ব্যাকআপ সফলভাবে ইমপোর্ট ও সিঙ্ক হয়েছে!');
    } else {
      showToast('✅ ব্যাকআপ ইমপোর্ট সম্পন্ন হয়েছে!');
    }
  };

  // Single Unified Google Login (Works identically on Android APK & Web with exact same UID)
  const handleGoogleLogin = async () => {
    try {
      if (hasNativeAndroidGooglePicker()) {
        const res = await signInWithNativeAndroidGoogle(auth);
        showToast(`✓ ${res.resolvedEmail || 'Google অ্যাকাউন্ট'} সফলভাবে সংযুক্ত হয়েছে!`);
        return;
      }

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
        isOnline={isOnline}
        pendingSyncCount={pendingQueue.length}
        isSyncing={isSyncing}
        onSyncClick={handleSyncButtonClick}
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
      />

      <main style={{ padding: '16px 16px', flex: 1 }}>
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
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" width="28" height="28">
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
