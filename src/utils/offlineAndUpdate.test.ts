import test from 'node:test';
import assert from 'node:assert/strict';
import {
  enqueueSyncMutation,
  dequeueSyncMutation,
  reconcileCloudWithPendingQueue,
  PendingSyncItem,
} from './offlineSync';
import { parseVersionParts, isNewerVersion } from './appUpdater';
import { Customer } from '../types';

const sampleCustomerA: Customer = {
  id: '101',
  name: 'রহিম উদ্দিন',
  father: 'করিম উদ্দিন',
  address: 'ঢাকা',
  mobile: '01711223344',
  sms: '1234567890123',
  dueDate: '15',
  lastPaidMonth: '2026-11',
};

const sampleCustomerB: Customer = {
  id: '102',
  name: 'সালমা বেগম',
  father: 'আবুল কাশেম',
  address: 'চট্টগ্রাম',
  mobile: '01811223344',
  sms: '9876543210123',
  dueDate: '20',
  lastPaidMonth: '',
};

test('enqueueSyncMutation deduplicates mutations for the same customer ID', () => {
  let queue: PendingSyncItem[] = [];
  queue = enqueueSyncMutation(queue, {
    id: '101',
    action: 'upsert',
    customer: { ...sampleCustomerA, lastPaidMonth: '' },
    timestamp: 1000,
  });
  queue = enqueueSyncMutation(queue, {
    id: '101',
    action: 'upsert',
    customer: { ...sampleCustomerA, lastPaidMonth: '2026-11' },
    timestamp: 2000,
  });

  assert.equal(queue.length, 1);
  assert.equal(queue[0].customer?.lastPaidMonth, '2026-11');
  assert.equal(queue[0].timestamp, 2000);
});

test('dequeueSyncMutation removes completed mutation only if not superseded by newer offline edit', () => {
  const queue: PendingSyncItem[] = [
    { id: '101', action: 'upsert', customer: sampleCustomerA, timestamp: 3000 },
    { id: '102', action: 'delete', timestamp: 1500 },
  ];

  // Attempt to dequeue 101 with an older timestamp (2000) -> should keep 101
  const afterStaleComplete = dequeueSyncMutation(queue, '101', 2000);
  assert.equal(afterStaleComplete.length, 2);

  // Dequeue 101 with matching timestamp (3000) -> should remove 101
  const afterValidComplete = dequeueSyncMutation(queue, '101', 3000);
  assert.equal(afterValidComplete.length, 1);
  assert.equal(afterValidComplete[0].id, '102');
});

test('reconcileCloudWithPendingQueue preserves offline edits and deletions against cloud snapshot', () => {
  const cloudList: Customer[] = [
    { ...sampleCustomerA, lastPaidMonth: '' }, // stale unpaid in cloud
    sampleCustomerB, // deleted offline
  ];
  const pendingQueue: PendingSyncItem[] = [
    {
      id: '101',
      action: 'upsert',
      customer: { ...sampleCustomerA, lastPaidMonth: '2026-11' }, // marked paid offline
      timestamp: 5000,
    },
    {
      id: '102',
      action: 'delete',
      timestamp: 5100,
    },
  ];

  const reconciled = reconcileCloudWithPendingQueue(cloudList, [], pendingQueue);
  assert.equal(reconciled.length, 1);
  assert.equal(reconciled[0].id, '101');
  assert.equal(reconciled[0].lastPaidMonth, '2026-11');
});

test('parseVersionParts and isNewerVersion accurately detect auto-incremented APK updates', () => {
  assert.deepEqual(parseVersionParts('v2.0.15'), [2, 0, 15]);
  assert.equal(isNewerVersion('2.0.1', '2.0.2'), true);
  assert.equal(isNewerVersion('2.0.5', '2.0.5'), false);
  assert.equal(isNewerVersion('2.0.10', '2.0.2'), false);
  assert.equal(isNewerVersion('2.0.1', '2.0.1', 101, 102), true);
});

test('normalizeGmailInput, getCleanUserEmail, and getSavedGmailAccounts have no default Gmail', async () => {
  const {
    normalizeGmailInput,
    getCleanUserEmail,
    deriveAppPasswordForEmail,
    getSavedGmailAccounts,
  } = await import('./authHelpers');
  assert.equal(normalizeGmailInput('user1'), 'user1@gmail.com');
  assert.equal(normalizeGmailInput('  User2@Gmail.com '), 'user2@gmail.com');
  assert.equal(
    getCleanUserEmail({ email: 'user2+biddut@gmail.com' }),
    'user2@gmail.com'
  );
  // Fresh storage has no default Gmail pre-populated
  assert.deepEqual(getSavedGmailAccounts(), []);

  const pw1 = await deriveAppPasswordForEmail('user2@gmail.com');
  const pw2 = await deriveAppPasswordForEmail('user2+biddut@gmail.com');
  assert.equal(pw1, pw2);
});

test('cleanChangelogItems removes signature, SHA1, and markdown headers leaving only clean changes', async () => {
  const { cleanChangelogItems, isAutoUpdateEnabled } = await import('./appUpdater');
  const rawNotes = `
    ## ⚡ বিদ্যুৎ বিল — Android APK রিলিজ (v2.0.5)
    ### 📋 রিলিজ নোট ও পরিবর্তনসমূহ:
    • যেকোনো Gmail দিয়ে সরাসরি লগইন
    • অ্যাপের ভেতর সরাসরি অটো-আপডেট সুবিধা
    ---
    - **সিগনেচার (Same Signature)**: SHA1: A7:F8:FB
    - নিচের ফাইলটি ক্লিক করে ডাউনলোড করুন
  `;
  const cleaned = cleanChangelogItems(rawNotes);
  assert.deepEqual(cleaned, [
    'যেকোনো Gmail দিয়ে সরাসরি লগইন',
    'অ্যাপের ভেতর সরাসরি অটো-আপডেট সুবিধা',
  ]);
  assert.equal(isAutoUpdateEnabled(), true);
});

test('pickNativeAndroidGoogleAccount resolves with the phone Gmail picked via native Android AccountManager', async () => {
  const { hasNativeAndroidGooglePicker, pickNativeAndroidGoogleAccount } = await import(
    './authHelpers'
  );

  // Mock global window with AndroidApkUpdater.pickGoogleAccount
  const g = globalThis as any;
  g.window = g.window || {};
  g.window.AndroidApkUpdater = {
    isNativeApk: () => true,
    pickGoogleAccount: () => {
      setTimeout(() => {
        if (g.window.__onNativeGoogleAccountPicked) {
          g.window.__onNativeGoogleAccountPicked('phone.user@gmail.com');
        }
      }, 5);
    },
  };

  assert.equal(hasNativeAndroidGooglePicker(), true);
  const picked = await pickNativeAndroidGoogleAccount();
  assert.equal(picked, 'phone.user@gmail.com');

  delete g.window.AndroidApkUpdater;
});

test('formatLastBackupTimeBn and isAutoCloudBackupEnabled handle 1-click backup states cleanly', async () => {
  const { formatLastBackupTimeBn, isAutoCloudBackupEnabled } = await import('./offlineSync');
  assert.equal(formatLastBackupTimeBn(null), 'এখনো ব্যাকআপ নেওয়া হয়নি');
  const formatted = formatLastBackupTimeBn('2026-11-10T16:30:00.000Z');
  assert.equal(typeof formatted, 'string');
  assert.equal(formatted.length > 5, true);
  assert.equal(isAutoCloudBackupEnabled(), true);
});

test('getUserScopeKey and getSharedAccountKey enforce strict multi-tenant isolation with zero foreign UIDs', async () => {
  const {
    getSharedAccountKey,
    getCleanUserEmail,
    getUserScopeKey,
    getLegacyMirrorKeysForUser,
    recordUserLinkedUid,
  } = await import('./authHelpers');

  const mockStorage: Record<string, string> = {};
  (globalThis as any).localStorage = {
    getItem: (k: string) => mockStorage[k] || null,
    setItem: (k: string, v: string) => {
      mockStorage[k] = v;
    },
    removeItem: (k: string) => {
      delete mockStorage[k];
    },
  };

  const userA = { uid: 'uid_rahat_1', email: 'rahatsharif10448@gmail.com' };
  const userB = { uid: 'uid_other_2', email: 'otheruser99@gmail.com' };

  // 1. Clean email normalization
  assert.equal(getCleanUserEmail(userA), 'rahatsharif10448@gmail.com');
  assert.equal(getCleanUserEmail(userB), 'otheruser99@gmail.com');

  // 2. Local storage namespaces are strictly isolated per user
  assert.equal(getUserScopeKey(userA), 'rahatsharif10448_gmail_com');
  assert.ok(getUserScopeKey(userA) !== getUserScopeKey(userB));

  // 3. Firestore primary bucket uses user.uid to satisfy security rules (request.auth.uid == userId)
  assert.equal(getSharedAccountKey(userA), 'uid_rahat_1');
  assert.equal(getSharedAccountKey(userB), 'uid_other_2');

  // 4. Zero foreign UIDs in legacy mirror keys
  const mirrorA = getLegacyMirrorKeysForUser(userA);
  assert.equal(mirrorA.includes('zHb7bQNqDfcDutkSKB3GCohaUuz2'), false);
  assert.equal(mirrorA.includes('xnqMg1msvZdxwAWb9C6cCj0MBdW2'), false);
  assert.equal(mirrorA.includes('WmeP8OzuapeQGKyyctvPEevaLBH3'), false);
  assert.deepEqual(mirrorA, ['uid_rahat_1']);

  // 5. Linking alt UID for the exact same user on this device
  recordUserLinkedUid('rahatsharif10448@gmail.com', 'uid_rahat_legacy_pw');
  const mirrorAAfterLink = getLegacyMirrorKeysForUser(userA);
  assert.equal(mirrorAAfterLink.includes('uid_rahat_legacy_pw'), true);
  // User B still gets only their own UID
  assert.deepEqual(getLegacyMirrorKeysForUser(userB), ['uid_other_2']);
});

test('googleDriveBackup defines drive.file & drive.appdata SCOPES and normalizes restored customers', async () => {
  const {
    SCOPES,
    DRIVE_BACKUP_FILENAME,
    normalizeRestoredCustomers,
    getDriveAccessToken,
    clearDriveAccessToken,
  } = await import('./googleDriveBackup');

  assert.deepEqual(SCOPES, [
    'https://www.googleapis.com/auth/drive.file',
    'https://www.googleapis.com/auth/drive.appdata',
  ]);
  assert.equal(DRIVE_BACKUP_FILENAME, 'Biddut_Bill_Drive_Backup.json');

  const restored = normalizeRestoredCustomers([
    {
      id: '101',
      name: 'মোঃ বেল্লাল শেখ',
      fatherName: 'কাসেম শেখ',
      address: 'ছোটোবাদুরা',
      mobile: '01766998577',
      smsAccount: '1032091754490',
      dueDate: '12',
      lastPaidMonth: '',
    },
  ]);

  assert.equal(restored.length, 1);
  assert.equal(restored[0].name, 'মোঃ বেল্লাল শেখ');
  assert.equal(restored[0].father, 'কাসেম শেখ');
  assert.equal(restored[0].sms, '1032091754490');

  clearDriveAccessToken();
  assert.equal(await getDriveAccessToken(), null);
});

test('recordUserLinkedUid keeps all UIDs for same Gmail and mergeCustomerLists unifies without duplicates', async () => {
  const {
    recordUserLinkedUid,
    getLegacyMirrorKeysForUser,
    getLastLocalOwnerUid,
    setLastLocalOwnerUid,
    mergeCustomerLists,
  } = await import('./authHelpers');

  const mockStorage: Record<string, string> = {};
  (globalThis as any).localStorage = {
    getItem: (k: string) => mockStorage[k] || null,
    setItem: (k: string, v: string) => {
      mockStorage[k] = v;
    },
    removeItem: (k: string) => {
      delete mockStorage[k];
    },
  };

  recordUserLinkedUid('same.user@gmail.com', 'uid_password_method');
  recordUserLinkedUid('same.user@gmail.com', 'uid_only_gmail_method');

  const keys = getLegacyMirrorKeysForUser({
    uid: 'uid_only_gmail_method',
    email: 'same.user+biddut@gmail.com',
  });
  assert.equal(keys.includes('uid_password_method'), true);
  assert.equal(keys.includes('uid_only_gmail_method'), true);

  setLastLocalOwnerUid('same_user_gmail_com', 'uid_password_method');
  assert.equal(getLastLocalOwnerUid('same_user_gmail_com'), 'uid_password_method');

  const listFromPw: Customer[] = [
    { ...sampleCustomerA, lastPaidMonth: '' },
  ];
  const listFromGmail: Customer[] = [
    { ...sampleCustomerA, lastPaidMonth: '2026-11' },
    sampleCustomerB,
  ];
  const merged = mergeCustomerLists(listFromPw, listFromGmail);
  assert.equal(merged.length, 2);
  assert.equal(merged[0].lastPaidMonth, '2026-11');
  assert.equal(merged[1].id, '102');
});

test('20-day post-dueDate cycle keeps customer Paid until 20 days after dueDate, then marks Unpaid (বকেয়া)', async () => {
  const {
    getActiveBillCycleKey,
    isCustomerPaidThisMonth,
    isCustomerDueTodayOrOverdue,
    getCountdownStatus,
    compareCycleKeys,
  } = await import('./bengali');

  // Case 1: dueDate = 15 (November 15 + 20 days = December 5)
  const cust15: Customer = {
    ...sampleCustomerA,
    dueDate: '১৫', // Bengali numerals also supported
    lastPaidMonth: '2026-11',
  };

  // Nov 12, Nov 20, Dec 1, Dec 4 -> STILL Paid (পরিশোধিত)
  assert.equal(isCustomerPaidThisMonth(cust15, new Date(2026, 10, 12, 10, 0, 0)), true);
  assert.equal(isCustomerPaidThisMonth(cust15, new Date(2026, 10, 20, 10, 0, 0)), true);
  assert.equal(isCustomerPaidThisMonth(cust15, new Date(2026, 11, 1, 10, 0, 0)), true);
  assert.equal(isCustomerPaidThisMonth(cust15, new Date(2026, 11, 4, 23, 59, 0)), true);

  const paidBanner = getCountdownStatus(cust15.dueDate, true, new Date(2026, 11, 1, 10, 0, 0));
  assert.equal(paidBanner?.type, 'paid');
  assert.equal(paidBanner?.message, '১৫ তারিখ · বিল পরিশোধিত');

  // Exactly 20 days after Nov 15 -> Dec 5 00:00:00 -> becomes বকেয়া again!
  assert.equal(getActiveBillCycleKey('15', new Date(2026, 11, 5, 0, 0, 0)), '2026-12');
  assert.equal(isCustomerPaidThisMonth(cust15, new Date(2026, 11, 5, 0, 0, 0)), false);
  // Not overdue yet on Dec 5 (due date is Dec 15)
  assert.equal(isCustomerDueTodayOrOverdue(cust15, new Date(2026, 11, 5, 12, 0, 0)), false);
  // Overdue on Dec 15+ if still unpaid
  assert.equal(isCustomerDueTodayOrOverdue(cust15, new Date(2026, 11, 16, 12, 0, 0)), true);

  // Case 2: dueDate = 5 (November 5 + 20 days = November 25)
  const cust5: Customer = {
    ...sampleCustomerB,
    dueDate: '5',
    lastPaidMonth: '2026-11',
  };
  assert.equal(isCustomerPaidThisMonth(cust5, new Date(2026, 10, 24, 23, 59, 0)), true);
  assert.equal(isCustomerPaidThisMonth(cust5, new Date(2026, 10, 25, 0, 0, 0)), false);
  assert.equal(getActiveBillCycleKey('5', new Date(2026, 10, 26, 10, 0, 0)), '2026-12');

  // Numeric cycle comparison fixes "2026-10" vs "2026-9"
  assert.ok(compareCycleKeys('2026-10', '2026-9') > 0);
});

test('sanitizeFirestoreDocId, normalizeDocToCustomer, and tombstones prevent deleted customer resurrection', async () => {
  const { sanitizeFirestoreDocId, buildUserCustomerPayload, normalizeDocToCustomer } =
    await import('./accountUnifier');
  const {
    recordCustomerDeletedTombstone,
    clearCustomerDeletedTombstone,
    loadDeletedTombstones,
    reconcileCloudWithPendingQueue,
  } = await import('./offlineSync');

  const mockStorage: Record<string, string> = {};
  (globalThis as any).localStorage = {
    getItem: (k: string) => mockStorage[k] || null,
    setItem: (k: string, v: string) => {
      mockStorage[k] = v;
    },
    removeItem: (k: string) => {
      delete mockStorage[k];
    },
  };

  // Exact doc ID preserved (never truncated by parseFloat!)
  const normCust = normalizeDocToCustomer(
    { id: '3f2504e0_abc', name: 'করিম মিয়া', sms: '1039998887776', dueDate: '15' },
    '3f2504e0_abc',
    'uid_1'
  );
  assert.equal(normCust?.id, '3f2504e0_abc');

  // Recording delete tombstone prevents stale cloud snapshot from restoring deleted customer
  recordCustomerDeletedTombstone('3f2504e0_abc', '1039998887776', 'test_scope');
  const tombstones = loadDeletedTombstones('test_scope');
  const afterDelete = reconcileCloudWithPendingQueue([normCust!], [], [], tombstones);
  assert.equal(afterDelete.length, 0);

  // Re-adding clears tombstone cleanly
  clearCustomerDeletedTombstone('3f2504e0_abc', '1039998887776', 'test_scope');
  const afterReAdd = reconcileCloudWithPendingQueue(
    [normCust!],
    [],
    [],
    loadDeletedTombstones('test_scope')
  );
  assert.equal(afterReAdd.length, 1);

  assert.equal(sanitizeFirestoreDocId('17312345.67'), '17312345_67');
  const payload = buildUserCustomerPayload(
    {
      id: '17312345.67',
      name: '',
      father: '',
      address: '',
      mobile: '01700000000',
      sms: '1030000000001',
      dueDate: '18',
      lastPaidMonth: '2026-11',
    },
    'uid_google_1'
  );
  assert.equal(payload.id, '17312345_67');
  assert.equal(payload.name, '1030000000001');
  assert.equal(payload.userId, 'uid_google_1');
});

test('getRuntimeAppVersionCode reads Android PackageManager version so installed APK never re-prompts same version', async () => {
  const { getRuntimeAppVersion, getRuntimeAppVersionCode, isNewerVersion } = await import(
    './appUpdater'
  );
  const { getPersistedActiveScopeKey, setPersistedActiveScopeKey } = await import('./authHelpers');

  const g = globalThis as any;
  g.window = g.window || {};
  g.window.AndroidApkUpdater = {
    isNativeApk: () => true,
    getInstalledVersionName: () => '2.0.37',
    getInstalledVersionCode: () => 137,
  };

  assert.equal(getRuntimeAppVersion(), '2.0.37');
  assert.equal(getRuntimeAppVersionCode(), 137);
  // Same version installed -> must NOT report an update!
  assert.equal(isNewerVersion(getRuntimeAppVersion(), '2.0.37', getRuntimeAppVersionCode(), 137), false);
  // Strictly newer version -> reports update!
  assert.equal(isNewerVersion(getRuntimeAppVersion(), '2.0.38', getRuntimeAppVersionCode(), 138), true);

  setPersistedActiveScopeKey('rahat_gmail_com');
  assert.equal(getPersistedActiveScopeKey(), 'rahat_gmail_com');

  delete g.window.AndroidApkUpdater;
});




