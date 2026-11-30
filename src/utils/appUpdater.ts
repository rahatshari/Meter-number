export interface AppUpdateInfo {
  currentVersion: string;
  currentVersionCode: number;
  latestVersion: string;
  latestVersionCode: number;
  hasUpdate: boolean;
  apkDownloadUrl: string;
  releasePageUrl: string;
  releaseNotes: string;
  publishedAt: string;
}

declare global {
  interface Window {
    AndroidApkUpdater?: {
      isNativeApk?: () => boolean;
      getInstalledVersionName?: () => string;
      getInstalledVersionCode?: () => number;
      downloadAndInstall?: (apkUrl: string) => void;
      downloadJsonBackupToPhone?: (jsonContent: string, fileName: string) => void;
      signInWithGoogle?: () => void;
      pickGoogleAccount?: () => void;
      saveBackupToGoogleDrive?: (jsonContent: string, fileName: string) => void;
    };
    AndroidNativeAuth?: {
      isNativeApk?: () => boolean;
      getInstalledVersionName?: () => string;
      getInstalledVersionCode?: () => number;
      downloadJsonBackupToPhone?: (jsonContent: string, fileName: string) => void;
      signInWithGoogle?: () => void;
      pickGoogleAccount?: () => void;
      saveBackupToGoogleDrive?: (jsonContent: string, fileName: string) => void;
    };
    __onApkDownloadProgress?: (
      percent: number,
      status: 'downloading' | 'installing' | 'done' | 'error',
      errorMsg?: string
    ) => void;
    __onJsonBackupSaved?: (success: boolean, fileName: string, errorMsg?: string) => void;
    __onNativeGoogleSignInSuccess?: (idToken: string, email: string) => void;
    __onNativeGoogleAccountPicked?: (email: string) => void;
    __onNativeGoogleAccountCancelled?: () => void;
    __onNativeGoogleAccountError?: (errorMsg: string) => void;
  }
}

const envMeta = (import.meta as unknown as { env?: Record<string, string | undefined> }).env || {};

const BUILD_VERSION: string = envMeta.VITE_APP_VERSION || '2.0.1';
const BUILD_VERSION_CODE: number = Number(envMeta.VITE_APP_VERSION_CODE || 101);
export const GITHUB_REPO: string = envMeta.VITE_GITHUB_REPO || 'rahatshari/Meter-number';

export const DEFAULT_APK_DOWNLOAD_URL = `https://github.com/${GITHUB_REPO}/releases/latest/download/Biddut-Bill-latest.apk`;
export const DEFAULT_RELEASE_PAGE_URL = `https://github.com/${GITHUB_REPO}/releases/latest`;
export const REMOTE_PAGES_VERSION_JSON_URL = `https://rahatshari.github.io/Meter-number/version.json`;

const AUTO_UPDATE_STORAGE_KEY = 'biddut_bill_auto_update_enabled';
const DOWNLOADED_VERSION_CODE_KEY = 'biddut_last_downloaded_apk_code';

/**
 * Reads the real installed APK version directly from Android PackageManager when inside the APK,
 * guaranteeing that after an update is installed it never reports a stale cached JS version!
 */
export function getRuntimeAppVersion(): string {
  if (typeof window !== 'undefined') {
    try {
      const nativeVer = window.AndroidApkUpdater?.getInstalledVersionName?.();
      if (nativeVer && String(nativeVer).trim()) {
        return String(nativeVer).trim().replace(/^[vV]/, '');
      }
    } catch {
      // fallback to build version
    }
  }
  return BUILD_VERSION;
}

export function getRuntimeAppVersionCode(): number {
  if (typeof window !== 'undefined') {
    try {
      const nativeCode = window.AndroidApkUpdater?.getInstalledVersionCode?.();
      if (typeof nativeCode === 'number' && nativeCode > 0) {
        return nativeCode;
      }
    } catch {
      // fallback to build code
    }
  }
  return BUILD_VERSION_CODE;
}

export const APP_VERSION: string = getRuntimeAppVersion();
export const APP_VERSION_CODE: number = getRuntimeAppVersionCode();

export function markVersionDownloadedInSession(versionCode: number): void {
  if (typeof sessionStorage === 'undefined' || !versionCode) return;
  try {
    sessionStorage.setItem(DOWNLOADED_VERSION_CODE_KEY, String(versionCode));
  } catch {
    // ignore
  }
}

export function wasVersionDownloadedInSession(versionCode: number): boolean {
  if (typeof sessionStorage === 'undefined' || !versionCode) return false;
  try {
    return Number(sessionStorage.getItem(DOWNLOADED_VERSION_CODE_KEY) || 0) >= versionCode;
  } catch {
    return false;
  }
}

export function isAutoUpdateEnabled(): boolean {
  if (typeof localStorage === 'undefined') return true;
  try {
    const val = localStorage.getItem(AUTO_UPDATE_STORAGE_KEY);
    if (val === null) return true;
    return val === 'true';
  } catch {
    return true;
  }
}

export function setAutoUpdateEnabled(enabled: boolean): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(AUTO_UPDATE_STORAGE_KEY, enabled ? 'true' : 'false');
  } catch {
    // ignore storage write error
  }
}

export function isNativeAndroidApk(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean(window.AndroidApkUpdater) &&
    typeof window.AndroidApkUpdater?.downloadAndInstall === 'function'
  );
}

export function parseVersionParts(versionStr: string): number[] {
  if (!versionStr) return [0, 0, 0];
  const cleaned = String(versionStr).trim().replace(/^[vV]/, '').split('-')[0];
  const parts = cleaned.split('.').map((p) => {
    const n = parseInt(p, 10);
    return isNaN(n) ? 0 : n;
  });
  while (parts.length < 3) parts.push(0);
  return parts;
}

export function isNewerVersion(
  currentVersion: string,
  remoteVersion: string,
  currentCode?: number,
  remoteCode?: number
): boolean {
  if (
    typeof currentCode === 'number' &&
    typeof remoteCode === 'number' &&
    !isNaN(currentCode) &&
    !isNaN(remoteCode) &&
    remoteCode !== currentCode
  ) {
    return remoteCode > currentCode;
  }

  const curr = parseVersionParts(currentVersion);
  const rem = parseVersionParts(remoteVersion);
  const len = Math.max(curr.length, rem.length);

  for (let i = 0; i < len; i++) {
    const c = curr[i] || 0;
    const r = rem[i] || 0;
    if (r > c) return true;
    if (r < c) return false;
  }
  return false;
}

export function cleanChangelogItems(notesText: string): string[] {
  if (!notesText) return [];
  const rawLines = notesText
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const cleaned: string[] = [];
  for (const line of rawLines) {
    if (line.startsWith('#') || line.startsWith('---')) continue;
    const text = line
      .replace(/^[•\-\*]\s*/, '')
      .replace(/\*\*/g, '')
      .replace(/`/g, '')
      .trim();

    if (!text) continue;

    const lower = text.toLowerCase();
    if (
      lower.includes('same signature') ||
      lower.includes('sha1:') ||
      text.includes('সিগনেচার') ||
      text.includes('অটোমেটিক ভার্সন') ||
      text.includes('ডাউনলোড ও আপডেট') ||
      text.includes('ক্লিক করে ডাউনলোড') ||
      (text.includes('রিলিজ নোট') && text.endsWith(':')) ||
      (text.includes('পরিবর্তনসমূহ') && text.endsWith(':'))
    ) {
      continue;
    }

    cleaned.push(text);
  }

  return cleaned;
}

/**
 * Checks for a newer APK release using:
 * 1. GitHub Releases `/releases/latest` (guaranteed completed APK asset), AND
 * 2. Remote GitHub Pages `https://rahatshari.github.io/Meter-number/version.json` (zero rate-limit on carrier IPs!).
 * Always compares against the real installed native APK version so an already-installed version
 * is NEVER prompted again!
 */
export async function checkForAppUpdate(
  overrideCurrentVersion?: string,
  overrideCurrentCode?: number
): Promise<AppUpdateInfo> {
  const currentVersion = overrideCurrentVersion || getRuntimeAppVersion();
  const currentVersionCode = overrideCurrentCode || getRuntimeAppVersionCode();

  const fallbackResult: AppUpdateInfo = {
    currentVersion,
    currentVersionCode,
    latestVersion: currentVersion,
    latestVersionCode: currentVersionCode,
    hasUpdate: false,
    apkDownloadUrl: DEFAULT_APK_DOWNLOAD_URL,
    releasePageUrl: DEFAULT_RELEASE_PAGE_URL,
    releaseNotes:
      '• অ্যাপের ভেতর থেকে সরাসরি ১-ট্যাপ ইন-অ্যাপ আপডেট\n• Material You আধুনিক ডিজাইন ও দ্রুত পারফরম্যান্স',
    publishedAt: new Date().toISOString(),
  };

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return fallbackResult;
  }

  // 1. Check GitHub Releases `/releases/latest` first (only returns releases whose APK upload is 100% complete)
  try {
    const res = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases/latest`, {
      headers: { Accept: 'application/vnd.github+json' },
      cache: 'no-store',
    });

    if (res.ok) {
      const data = await res.json();
      if (data && data.tag_name) {
        const rawTag: string = data.tag_name || '';
        const latestVersion = rawTag.replace(/^[vV]/, '') || currentVersion;
        const parts = parseVersionParts(latestVersion);
        const inferredCode = 100 + (parts[2] || 1);

        const assets: Array<{ name?: string; browser_download_url?: string }> = Array.isArray(
          data.assets
        )
          ? data.assets
          : [];
        const apkAsset =
          assets.find((a) => a.name && a.name.endsWith('.apk') && !a.name.includes('latest')) ||
          assets.find((a) => a.name && a.name.endsWith('.apk'));

        const apkDownloadUrl = apkAsset?.browser_download_url || DEFAULT_APK_DOWNLOAD_URL;
        const releasePageUrl = data.html_url || DEFAULT_RELEASE_PAGE_URL;
        const releaseNotes =
          data.body || `• সংস্করণ v${latestVersion} পারফরম্যান্স ও বাগ ফিক্স আপডেট`;
        const publishedAt = data.published_at || new Date().toISOString();

        const hasUpdate = isNewerVersion(
          currentVersion,
          latestVersion,
          currentVersionCode,
          inferredCode
        );

        return {
          currentVersion,
          currentVersionCode,
          latestVersion: hasUpdate ? latestVersion : currentVersion,
          latestVersionCode: hasUpdate ? inferredCode : currentVersionCode,
          hasUpdate,
          apkDownloadUrl,
          releasePageUrl,
          releaseNotes,
          publishedAt,
        };
      }
    }
  } catch {
    // Proceed to zero-rate-limit GitHub Pages version.json check below
  }

  // 2. Fallback (zero rate-limit on mobile carrier NAT): Remote GitHub Pages version.json
  try {
    const res = await fetch(`${REMOTE_PAGES_VERSION_JSON_URL}?t=${Date.now()}`, {
      cache: 'no-store',
    });
    if (res.ok) {
      const meta = await res.json();
      if (meta && meta.version) {
        const latestVersion = String(meta.version).replace(/^[vV]/, '');
        const latestVersionCode = Number(meta.versionCode) || currentVersionCode;
        const hasUpdate = isNewerVersion(
          currentVersion,
          latestVersion,
          currentVersionCode,
          latestVersionCode
        );

        return {
          currentVersion,
          currentVersionCode,
          latestVersion: hasUpdate ? latestVersion : currentVersion,
          latestVersionCode: hasUpdate ? latestVersionCode : currentVersionCode,
          hasUpdate,
          apkDownloadUrl: meta.latestApkUrl || meta.apkUrl || DEFAULT_APK_DOWNLOAD_URL,
          releasePageUrl: meta.releasePageUrl || DEFAULT_RELEASE_PAGE_URL,
          releaseNotes: meta.notes || `• সংস্করণ v${latestVersion} রিলিজ হয়েছে।`,
          publishedAt: meta.publishedAt || new Date().toISOString(),
        };
      }
    }
  } catch {
    // ignore fetch error
  }

  return fallbackResult;
}

export function triggerApkUpdateDownload(
  apkUrl: string,
  onProgress?: (
    percent: number,
    status: 'downloading' | 'installing' | 'done' | 'error',
    errorMsg?: string
  ) => void
): void {
  const targetUrl = apkUrl || DEFAULT_APK_DOWNLOAD_URL;

  if (isNativeAndroidApk() && window.AndroidApkUpdater?.downloadAndInstall) {
    if (onProgress) {
      window.__onApkDownloadProgress = (pct, status, err) => {
        onProgress(pct, status, err);
      };
    }
    window.AndroidApkUpdater.downloadAndInstall(targetUrl);
    return;
  }

  if (onProgress) {
    onProgress(35, 'downloading');
    setTimeout(() => onProgress(80, 'downloading'), 350);
    setTimeout(() => onProgress(100, 'done'), 800);
  }

  const link = document.createElement('a');
  link.href = targetUrl;
  link.setAttribute('download', 'Biddut-Bill-update.apk');
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
