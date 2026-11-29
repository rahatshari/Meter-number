package com.rahatshari.meternumber;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.os.Message;
import android.webkit.CookieManager;
import android.webkit.DownloadListener;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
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
import java.net.HttpURLConnection;
import java.net.URL;

public class MainActivity extends BridgeActivity {
    private static final int RC_GOOGLE_SIGN_IN = 9001;
    private static final String WEB_CLIENT_ID = "642666694691-7jdcvl05jek4drlr0is8ft79immhsrrq.apps.googleusercontent.com";
    private WebView appWebView;
    private GoogleSignInClient googleSignInClient;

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

                // Also intercept any direct .apk download links inside WebView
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
    public void onActivityResult(int requestCode, int resultCode, Intent data) {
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
                // Sign out cached selection first so account chooser always lets user pick any Google account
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

    private void startNativeApkDownloadAndInstall(final String apkUrl) {
        new Thread(() -> {
            HttpURLConnection conn = null;
            InputStream input = null;
            FileOutputStream output = null;
            try {
                notifyJsProgress(5, "downloading", "");

                String currentUrl = apkUrl;
                int redirects = 0;
                while (redirects < 10) {
                    URL url = new URL(currentUrl);
                    conn = (HttpURLConnection) url.openConnection();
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
                        if (location == null) break;
                        currentUrl = location;
                        redirects++;
                    } else {
                        break;
                    }
                }

                if (conn == null || conn.getResponseCode() != HttpURLConnection.HTTP_OK) {
                    notifyJsProgress(0, "error", "APK ডাউনলোড সার্ভার সাড়া দেয়নি");
                    return;
                }

                int fileLength = conn.getContentLength();
                File apkFile = new File(getCacheDir(), "Biddut-Bill-update.apk");
                if (apkFile.exists()) {
                    apkFile.delete();
                }

                input = conn.getInputStream();
                output = new FileOutputStream(apkFile);

                byte[] buffer = new byte[8192];
                long total = 0;
                int count;
                int lastReported = 5;

                while ((count = input.read(buffer)) != -1) {
                    total += count;
                    output.write(buffer, 0, count);
                    if (fileLength > 0) {
                        int pct = (int) ((total * 95) / fileLength) + 5;
                        if (pct > 99) pct = 99;
                        if (pct >= lastReported + 4) {
                            lastReported = pct;
                            notifyJsProgress(pct, "downloading", "");
                        }
                    }
                }
                output.flush();
                output.close();
                output = null;
                input.close();
                input = null;

                notifyJsProgress(100, "installing", "");

                Uri apkUri = FileProvider.getUriForFile(
                    MainActivity.this,
                    getPackageName() + ".fileprovider",
                    apkFile
                );

                Intent installIntent = new Intent(Intent.ACTION_VIEW);
                installIntent.setDataAndType(apkUri, "application/vnd.android.package-archive");
                installIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                installIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(installIntent);

                notifyJsProgress(100, "done", "");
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

                // First try opening the official Google Drive app's "Save to Drive" screen directly
                Intent driveIntent = new Intent(Intent.ACTION_SEND);
                driveIntent.setType("application/json");
                driveIntent.putExtra(Intent.EXTRA_STREAM, fileUri);
                driveIntent.putExtra(Intent.EXTRA_SUBJECT, safeName);
                driveIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                driveIntent.setPackage("com.google.android.apps.docs");

                try {
                    startActivity(driveIntent);
                } catch (Exception notInstalled) {
                    // Fallback to system share sheet so user can pick Drive or any cloud storage app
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

    public class AndroidApkUpdater {
        @JavascriptInterface
        public boolean isNativeApk() {
            return true;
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
