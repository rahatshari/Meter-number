package com.rahatshari.meternumber;

import android.app.Activity;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.Message;
import android.provider.MediaStore;
import android.provider.Settings;
import android.webkit.CookieManager;
import android.webkit.DownloadListener;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.Toast;
import androidx.core.content.FileProvider;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebChromeClient;
import com.google.android.gms.auth.api.signin.GoogleSignIn;
import com.google.android.gms.auth.api.signin.GoogleSignInAccount;
import com.google.android.gms.auth.api.signin.GoogleSignInClient;
import com.google.android.gms.auth.api.signin.GoogleSignInOptions;
import com.google.android.gms.auth.api.signin.GoogleSignInStatusCodes;
import com.google.android.gms.common.api.ApiException;
import com.google.android.gms.tasks.Task;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

public class MainActivity extends BridgeActivity {
    private static final int RC_GOOGLE_SIGN_IN = 9001;
    private static final int RC_INSTALL_UNKNOWN_APPS = 9002;
    private static final int RC_CREATE_BACKUP_JSON = 9003;
    private static final String WEB_CLIENT_ID = "642666694691-7jdcvl05jek4drlr0is8ft79immhsrrq.apps.googleusercontent.com";
    private static final String FALLBACK_LATEST_APK_URL = "https://github.com/rahatshari/Meter-number/releases/latest/download/Biddut-Bill-latest.apk";
    private static final String PREFS_NAME = "biddut_apk_updater_prefs";
    private static final String KEY_LAST_VERSION_CODE = "last_version_code";

    private WebView appWebView;
    private GoogleSignInClient googleSignInClient;
    private File pendingInstallApkFile;
    private byte[] pendingBackupJsonBytes;
    private String pendingBackupFileName;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        try {
            GoogleSignInOptions gso = new GoogleSignInOptions.Builder(GoogleSignInOptions.DEFAULT_SIGN_IN)
                .requestIdToken(WEB_CLIENT_ID)
                .requestEmail()
                .requestProfile()
                .build();
            this.googleSignInClient = GoogleSignIn.getClient(this, gso);

            WebView webView = getBridge() != null ? getBridge().getWebView() : null;
            this.appWebView = webView;
            if (webView != null) {
                WebSettings settings = webView.getSettings();
                settings.setJavaScriptEnabled(true);
                settings.setDomStorageEnabled(true);
                settings.setDatabaseEnabled(true);
                settings.setSupportMultipleWindows(true);
                settings.setJavaScriptCanOpenWindowsAutomatically(true);

                // Clear stale WebView cache automatically whenever a newer APK version is installed
                int currentCode = readNativeVersionCode();
                SharedPreferences prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
                int prevCode = prefs.getInt(KEY_LAST_VERSION_CODE, -1);
                if (currentCode > 0 && currentCode != prevCode) {
                    webView.clearCache(true);
                    prefs.edit().putInt(KEY_LAST_VERSION_CODE, currentCode).apply();
                }

                // Strip "; wv" and "Version/4.0 " so Google OAuth never blocks Android WebView
                String originalUa = settings.getUserAgentString();
                if (originalUa != null) {
                    String cleanUa = originalUa.replace("; wv", "").replace("Version/4.0 ", "");
                    settings.setUserAgentString(cleanUa);
                }

                CookieManager cookieManager = CookieManager.getInstance();
                cookieManager.setAcceptCookie(true);
                cookieManager.setAcceptThirdPartyCookies(webView, true);

                // Register Native In-App APK Downloader, Package Installer & Native Google Sign-In Bridge
                AndroidApkUpdater nativeBridge = new AndroidApkUpdater();
                webView.addJavascriptInterface(nativeBridge, "AndroidApkUpdater");
                webView.addJavascriptInterface(nativeBridge, "AndroidNativeAuth");

                // Intercept direct .apk download links inside WebView
                webView.setDownloadListener(new DownloadListener() {
                    @Override
                    public void onDownloadStart(String url, String userAgent, String contentDisposition, String mimetype, long contentLength) {
                        if (url != null && (url.contains(".apk") || "application/vnd.android.package-archive".equals(mimetype))) {
                            startNativeApkDownloadAndInstall(url);
                        } else if (url != null) {
                            try {
                                Intent browserIntent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                                startActivity(browserIntent);
                            } catch (Exception ignored) {}
                        }
                    }
                });

                webView.setWebChromeClient(new BridgeWebChromeClient(getBridge()) {
                    @Override
                    public boolean onCreateWindow(WebView view, boolean isDialog, boolean isUserGesture, Message resultMsg) {
                        startNativeGoogleSignIn();
                        return false;
                    }
                });
            }
        } catch (Exception ignored) {}
    }

    @Override
    public void onResume() {
        super.onResume();
        if (pendingInstallApkFile != null && pendingInstallApkFile.exists()) {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O || getPackageManager().canRequestPackageInstalls()) {
                File toInstall = pendingInstallApkFile;
                pendingInstallApkFile = null;
                launchPackageInstallerIntent(toInstall);
            }
        }
    }

    private String readNativeVersionName() {
        try {
            PackageInfo pInfo = getPackageManager().getPackageInfo(getPackageName(), 0);
            if (pInfo != null && pInfo.versionName != null) {
                return pInfo.versionName;
            }
        } catch (Exception ignored) {}
        return "";
    }

    private int readNativeVersionCode() {
        try {
            PackageInfo pInfo = getPackageManager().getPackageInfo(getPackageName(), 0);
            if (pInfo != null) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                    return (int) pInfo.getLongVersionCode();
                }
                return pInfo.versionCode;
            }
        } catch (Exception ignored) {}
        return 0;
    }

    @Override
    public void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == RC_CREATE_BACKUP_JSON) {
            if (resultCode == Activity.RESULT_OK && data != null && data.getData() != null && pendingBackupJsonBytes != null) {
                OutputStream os = null;
                try {
                    os = getContentResolver().openOutputStream(data.getData());
                    if (os != null) {
                        os.write(pendingBackupJsonBytes);
                        os.flush();
                    }
                    String savedName = pendingBackupFileName != null ? pendingBackupFileName : "Biddut_Bill_Backup.json";
                    notifyJsJsonBackupResult(true, savedName, "");
                    Toast.makeText(this, "✅ ব্যাকআপ ফাইল ফোনে সেভ হয়েছে: " + savedName, Toast.LENGTH_LONG).show();
                } catch (Exception e) {
                    notifyJsJsonBackupResult(false, "", e.getMessage());
                } finally {
                    try { if (os != null) os.close(); } catch (Exception ignored) {}
                    pendingBackupJsonBytes = null;
                    pendingBackupFileName = null;
                }
            } else {
                pendingBackupJsonBytes = null;
                pendingBackupFileName = null;
            }
            return;
        }

        if (requestCode == RC_INSTALL_UNKNOWN_APPS) {
            if (pendingInstallApkFile != null && pendingInstallApkFile.exists()) {
                if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O || getPackageManager().canRequestPackageInstalls()) {
                    File toInstall = pendingInstallApkFile;
                    pendingInstallApkFile = null;
                    launchPackageInstallerIntent(toInstall);
                } else {
                    notifyJsProgress(0, "error", "অ্যাপ আপডেট করতে 'Install unknown apps' অনুমতি চালু করুন");
                }
            }
            return;
        }

        if (requestCode == RC_GOOGLE_SIGN_IN) {
            if (data == null && resultCode != Activity.RESULT_OK) {
                notifyJsGoogleAccountCancelled();
                return;
            }
            try {
                Task<GoogleSignInAccount> task = GoogleSignIn.getSignedInAccountFromIntent(data);
                GoogleSignInAccount account = task.getResult(ApiException.class);
                String idToken = account != null ? account.getIdToken() : null;
                String email = account != null ? account.getEmail() : null;
                if (idToken != null && !idToken.trim().isEmpty()) {
                    notifyJsGoogleSignInSuccess(idToken.trim(), email != null ? email.trim() : "");
                } else if (email != null && !email.trim().isEmpty()) {
                    notifyJsGoogleAccountPicked(email.trim());
                } else {
                    notifyJsGoogleAccountCancelled();
                }
            } catch (ApiException e) {
                int code = e.getStatusCode();
                if (code == GoogleSignInStatusCodes.SIGN_IN_CANCELLED || code == GoogleSignInStatusCodes.SIGN_IN_CURRENTLY_IN_PROGRESS || resultCode == Activity.RESULT_CANCELED) {
                    notifyJsGoogleAccountCancelled();
                } else {
                    notifyJsGoogleAccountError("Google Sign-In failed (code " + code + ")");
                }
            } catch (Exception e) {
                notifyJsGoogleAccountError(e.getMessage());
            }
            return;
        }
        super.onActivityResult(requestCode, resultCode, data);
    }

    private void startNativeGoogleSignIn() {
        runOnUiThread(() -> {
            try {
                if (googleSignInClient == null) {
                    GoogleSignInOptions gso = new GoogleSignInOptions.Builder(GoogleSignInOptions.DEFAULT_SIGN_IN)
                        .requestIdToken(WEB_CLIENT_ID)
                        .requestEmail()
                        .requestProfile()
                        .build();
                    googleSignInClient = GoogleSignIn.getClient(MainActivity.this, gso);
                }
                googleSignInClient.signOut().addOnCompleteListener(this, task -> {
                    try {
                        Intent signInIntent = googleSignInClient.getSignInIntent();
                        startActivityForResult(signInIntent, RC_GOOGLE_SIGN_IN);
                    } catch (Exception e) {
                        notifyJsGoogleAccountError(e.getMessage());
                    }
                });
            } catch (Exception e) {
                notifyJsGoogleAccountError(e.getMessage());
            }
        });
    }

    private void notifyJsGoogleSignInSuccess(final String idToken, final String email) {
        if (appWebView == null) return;
        final String safeToken = idToken == null ? "" : idToken.replace("\\", "\\\\").replace("'", "\\'").replace("\n", "").trim();
        final String safeEmail = email == null ? "" : email.replace("\\", "\\\\").replace("'", "\\'").replace("\n", "").trim();
        appWebView.post(() -> {
            try {
                appWebView.evaluateJavascript(
                    "if(window.__onNativeGoogleSignInSuccess){window.__onNativeGoogleSignInSuccess('" + safeToken + "','" + safeEmail + "');}" +
                    "else if(window.__onNativeGoogleAccountPicked){window.__onNativeGoogleAccountPicked('" + safeEmail + "');}",
                    null
                );
            } catch (Exception ignored) {}
        });
    }

    private void notifyJsGoogleAccountPicked(final String email) {
        if (appWebView == null) return;
        final String safeEmail = email == null ? "" : email.replace("'", "\\'").replace("\n", "").trim();
        appWebView.post(() -> {
            try {
                appWebView.evaluateJavascript(
                    "if(window.__onNativeGoogleAccountPicked){window.__onNativeGoogleAccountPicked('" + safeEmail + "');}",
                    null
                );
            } catch (Exception ignored) {}
        });
    }

    private void notifyJsGoogleAccountCancelled() {
        if (appWebView == null) return;
        appWebView.post(() -> {
            try {
                appWebView.evaluateJavascript(
                    "if(window.__onNativeGoogleAccountCancelled){window.__onNativeGoogleAccountCancelled();}",
                    null
                );
            } catch (Exception ignored) {}
        });
    }

    private void notifyJsGoogleAccountError(final String errorMsg) {
        if (appWebView == null) return;
        final String safeErr = errorMsg == null ? "" : errorMsg.replace("'", "\\'").replace("\n", " ");
        appWebView.post(() -> {
            try {
                appWebView.evaluateJavascript(
                    "if(window.__onNativeGoogleAccountError){window.__onNativeGoogleAccountError('" + safeErr + "');}",
                    null
                );
            } catch (Exception ignored) {}
        });
    }

    private void notifyJsProgress(final int percent, final String status, final String errorMsg) {
        if (appWebView == null) return;
        final String safeErr = errorMsg == null ? "" : errorMsg.replace("'", "\\'").replace("\n", " ");
        appWebView.post(() -> {
            try {
                appWebView.evaluateJavascript(
                    "if(window.__onApkDownloadProgress){window.__onApkDownloadProgress(" + percent + ",'" + status + "','" + safeErr + "');}",
                    null
                );
            } catch (Exception ignored) {}
        });
    }

    private HttpURLConnection openFollowingRedirects(String startUrl) throws Exception {
        String currentUrl = startUrl;
        int redirects = 0;
        while (redirects < 10) {
            URL url = new URL(currentUrl);
            HttpURLConnection conn = (HttpURLConnection) url.openConnection();
            conn.setInstanceFollowRedirects(false);
            conn.setConnectTimeout(20000);
            conn.setReadTimeout(30000);
            conn.setRequestProperty("User-Agent", "BiddutBill-Android-Updater");
            conn.connect();

            int code = conn.getResponseCode();
            if (code == HttpURLConnection.HTTP_MOVED_PERM ||
                code == HttpURLConnection.HTTP_MOVED_TEMP ||
                code == HttpURLConnection.HTTP_SEE_OTHER ||
                code == 307 || code == 308) {
                String location = conn.getHeaderField("Location");
                conn.disconnect();
                if (location == null) return conn;
                currentUrl = new URL(url, location).toString();
                redirects++;
            } else {
                return conn;
            }
        }
        return null;
    }

    private void launchPackageInstallerIntent(final File apkFile) {
        runOnUiThread(() -> {
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !getPackageManager().canRequestPackageInstalls()) {
                    pendingInstallApkFile = apkFile;
                    notifyJsProgress(100, "installing", "অনুগ্রহ করে 'Allow from this source' সুইচটি চালু করুন");
                    Intent permIntent = new Intent(
                        Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + getPackageName())
                    );
                    startActivityForResult(permIntent, RC_INSTALL_UNKNOWN_APPS);
                    return;
                }

                Uri apkUri = FileProvider.getUriForFile(
                    MainActivity.this,
                    getPackageName() + ".fileprovider",
                    apkFile
                );

                Intent installIntent = new Intent(Intent.ACTION_VIEW);
                installIntent.setDataAndType(apkUri, "application/vnd.android.package-archive");
                installIntent.putExtra(Intent.EXTRA_NOT_UNKNOWN_SOURCE, true);
                installIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                installIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(installIntent);

                notifyJsProgress(100, "done", "");
            } catch (Exception e) {
                notifyJsProgress(0, "error", e.getMessage());
            }
        });
    }

    private void startNativeApkDownloadAndInstall(final String apkUrl) {
        new Thread(() -> {
            HttpURLConnection conn = null;
            InputStream input = null;
            FileOutputStream output = null;
            try {
                notifyJsProgress(5, "downloading", "");

                conn = openFollowingRedirects(apkUrl);
                if (conn == null || conn.getResponseCode() != HttpURLConnection.HTTP_OK) {
                    if (conn != null) conn.disconnect();
                    if (!FALLBACK_LATEST_APK_URL.equals(apkUrl)) {
                        conn = openFollowingRedirects(FALLBACK_LATEST_APK_URL);
                    }
                }

                if (conn == null || conn.getResponseCode() != HttpURLConnection.HTTP_OK) {
                    notifyJsProgress(0, "error", "নতুন APK ফাইল এখনো প্রস্তুত হচ্ছে, ১ মিনিট পর আবার চেষ্টা করুন");
                    return;
                }

                long fileLength = Build.VERSION.SDK_INT >= Build.VERSION_CODES.N
                    ? conn.getContentLengthLong()
                    : conn.getContentLength();
                long effectiveLength = fileLength > 0 ? fileLength : 5_000_000L;

                File apkFile = new File(getCacheDir(), "Biddut-Bill-update.apk");
                if (apkFile.exists()) {
                    apkFile.delete();
                }

                input = conn.getInputStream();
                output = new FileOutputStream(apkFile);

                byte[] buffer = new byte[16384];
                long total = 0;
                int count;
                int lastReported = 5;

                while ((count = input.read(buffer)) != -1) {
                    total += count;
                    output.write(buffer, 0, count);
                    int pct = (int) ((total * 94L) / effectiveLength) + 5;
                    if (pct > 99) pct = 99;
                    if (pct >= lastReported + 3) {
                        lastReported = pct;
                        notifyJsProgress(pct, "downloading", "");
                    }
                }
                output.flush();
                output.close();
                output = null;
                input.close();
                input = null;

                notifyJsProgress(100, "installing", "");
                launchPackageInstallerIntent(apkFile);
            } catch (Exception e) {
                notifyJsProgress(0, "error", e.getMessage());
            } finally {
                try { if (output != null) output.close(); } catch (Exception ignored) {}
                try { if (input != null) input.close(); } catch (Exception ignored) {}
                if (conn != null) conn.disconnect();
            }
        }).start();
    }

    private void shareJsonToGoogleDrive(final String jsonContent, final String fileName) {
        runOnUiThread(() -> {
            FileOutputStream fos = null;
            try {
                String safeName = (fileName == null || fileName.trim().isEmpty())
                    ? "Biddut_Bill_Backup.json"
                    : fileName.trim();
                File backupFile = new File(getCacheDir(), safeName);
                fos = new FileOutputStream(backupFile);
                fos.write((jsonContent == null ? "{}" : jsonContent).getBytes("UTF-8"));
                fos.flush();
                fos.close();
                fos = null;

                Uri fileUri = FileProvider.getUriForFile(
                    MainActivity.this,
                    getPackageName() + ".fileprovider",
                    backupFile
                );

                Intent driveIntent = new Intent(Intent.ACTION_SEND);
                driveIntent.setType("application/json");
                driveIntent.putExtra(Intent.EXTRA_STREAM, fileUri);
                driveIntent.putExtra(Intent.EXTRA_SUBJECT, safeName);
                driveIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                driveIntent.setPackage("com.google.android.apps.docs");

                try {
                    startActivity(driveIntent);
                } catch (Exception notInstalled) {
                    Intent chooserIntent = new Intent(Intent.ACTION_SEND);
                    chooserIntent.setType("application/json");
                    chooserIntent.putExtra(Intent.EXTRA_STREAM, fileUri);
                    chooserIntent.putExtra(Intent.EXTRA_SUBJECT, safeName);
                    chooserIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    startActivity(Intent.createChooser(chooserIntent, "Google Drive-এ ব্যাকআপ সেভ করুন"));
                }
            } catch (Exception ignored) {
            } finally {
                try { if (fos != null) fos.close(); } catch (Exception ignored) {}
            }
        });
    }

    private void notifyJsJsonBackupResult(final boolean success, final String fileName, final String errorMsg) {
        if (appWebView == null) return;
        final String safeFile = fileName == null ? "" : fileName.replace("\\", "\\\\").replace("'", "\\'").replace("\n", " ");
        final String safeErr = errorMsg == null ? "" : errorMsg.replace("\\", "\\\\").replace("'", "\\'").replace("\n", " ");
        appWebView.post(() -> {
            try {
                appWebView.evaluateJavascript(
                    "if(window.__onJsonBackupSaved){window.__onJsonBackupSaved(" + success + ",'" + safeFile + "','" + safeErr + "');}",
                    null
                );
            } catch (Exception ignored) {}
        });
    }

    private void saveJsonBackupToPhoneDownloads(final String jsonContent, final String fileName) {
        new Thread(() -> {
            final String safeName = (fileName == null || fileName.trim().isEmpty())
                ? "Biddut_Bill_Backup.json"
                : fileName.trim().replaceAll("[^a-zA-Z0-9._\\-]", "_");
            final byte[] bytes = (jsonContent == null ? "{}" : jsonContent).getBytes(StandardCharsets.UTF_8);

            // 1. Android 10+ (API 29+): Save directly to phone's Downloads folder via MediaStore (zero permission required!)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                OutputStream os = null;
                Uri itemUri = null;
                try {
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.Downloads.DISPLAY_NAME, safeName);
                    values.put(MediaStore.Downloads.MIME_TYPE, "application/json");
                    values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
                    values.put(MediaStore.Downloads.IS_PENDING, 1);

                    itemUri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                    if (itemUri == null) {
                        throw new Exception("MediaStore insert returned null");
                    }

                    os = getContentResolver().openOutputStream(itemUri);
                    if (os == null) {
                        throw new Exception("OutputStream null");
                    }
                    os.write(bytes);
                    os.flush();
                    os.close();
                    os = null;

                    ContentValues doneValues = new ContentValues();
                    doneValues.put(MediaStore.Downloads.IS_PENDING, 0);
                    getContentResolver().update(itemUri, doneValues, null, null);

                    notifyJsJsonBackupResult(true, safeName, "");
                    runOnUiThread(() ->
                        Toast.makeText(MainActivity.this, "✅ Downloads ফোল্ডারে সেভ হয়েছে: " + safeName, Toast.LENGTH_LONG).show()
                    );
                    return;
                } catch (Exception e) {
                    try { if (os != null) os.close(); } catch (Exception ignored) {}
                    if (itemUri != null) {
                        try { getContentResolver().delete(itemUri, null, null); } catch (Exception ignored) {}
                    }
                }
            } else {
                // 2. Android 7-9: Try public Downloads directory first
                FileOutputStream fos = null;
                try {
                    File downloadsDir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
                    if (!downloadsDir.exists()) {
                        downloadsDir.mkdirs();
                    }
                    File outFile = new File(downloadsDir, safeName);
                    if (outFile.exists()) {
                        String base = safeName.endsWith(".json") ? safeName.substring(0, safeName.length() - 5) : safeName;
                        outFile = new File(downloadsDir, base + "_" + (System.currentTimeMillis() % 10000) + ".json");
                    }
                    fos = new FileOutputStream(outFile);
                    fos.write(bytes);
                    fos.flush();
                    fos.close();
                    fos = null;

                    final String finalName = outFile.getName();
                    notifyJsJsonBackupResult(true, finalName, "");
                    runOnUiThread(() ->
                        Toast.makeText(MainActivity.this, "✅ Downloads ফোল্ডারে সেভ হয়েছে: " + finalName, Toast.LENGTH_LONG).show()
                    );
                    return;
                } catch (Exception ignored) {
                    try { if (fos != null) fos.close(); } catch (Exception ignoredClose) {}
                }
            }

            // 3. Universal Fallback: Open Android native "Save File" picker (Storage Access Framework)
            runOnUiThread(() -> {
                try {
                    pendingBackupJsonBytes = bytes;
                    pendingBackupFileName = safeName;
                    Intent createIntent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                    createIntent.addCategory(Intent.CATEGORY_OPENABLE);
                    createIntent.setType("application/json");
                    createIntent.putExtra(Intent.EXTRA_TITLE, safeName);
                    startActivityForResult(createIntent, RC_CREATE_BACKUP_JSON);
                } catch (Exception e) {
                    notifyJsJsonBackupResult(false, "", e.getMessage());
                }
            });
        }).start();
    }

    public class AndroidApkUpdater {
        @JavascriptInterface
        public boolean isNativeApk() {
            return true;
        }

        @JavascriptInterface
        public String getInstalledVersionName() {
            return readNativeVersionName();
        }

        @JavascriptInterface
        public int getInstalledVersionCode() {
            return readNativeVersionCode();
        }

        @JavascriptInterface
        public void signInWithGoogle() {
            startNativeGoogleSignIn();
        }

        @JavascriptInterface
        public void pickGoogleAccount() {
            startNativeGoogleSignIn();
        }

        @JavascriptInterface
        public void downloadJsonBackupToPhone(String jsonContent, String fileName) {
            saveJsonBackupToPhoneDownloads(jsonContent, fileName);
        }

        @JavascriptInterface
        public void saveBackupToGoogleDrive(String jsonContent, String fileName) {
            shareJsonToGoogleDrive(jsonContent, fileName);
        }

        @JavascriptInterface
        public void downloadAndInstall(String apkUrl) {
            if (apkUrl == null || apkUrl.trim().isEmpty()) return;
            startNativeApkDownloadAndInstall(apkUrl.trim());
        }
    }
}
