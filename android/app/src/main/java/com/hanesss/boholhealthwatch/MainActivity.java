package com.hanesss.boholhealthwatch;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.window.OnBackInvokedCallback;
import android.window.OnBackInvokedDispatcher;

import androidx.core.app.NotificationManagerCompat;

public class MainActivity extends Activity {
    static final String EXTRA_REPORT = "report";
    private static final String KEY_ASKED = "asked_notifications";
    private static final String HOME = "file:///android_asset/www/index.html";
    private WebView web;
    private OnBackInvokedCallback backCallback;
    private boolean backRegistered;

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        web = new WebView(this);
        // Same sea blue as the logo screen, so the page never flashes white while it loads.
        web.setBackgroundColor(0xFF06374A);
        // Android 15+ draws apps behind the status and navigation bars. The sea-blue frame fills those bars,
        // and its padding keeps the page clear of them and of the keyboard.
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(0xFF06374A);
        root.addView(web, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        root.setOnApplyWindowInsetsListener((v, insets) -> {
            int top, bottom, left, right;
            if (Build.VERSION.SDK_INT >= 30) {
                android.graphics.Insets bars = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                android.graphics.Insets ime = insets.getInsets(WindowInsets.Type.ime());
                top = bars.top; left = bars.left; right = bars.right; bottom = Math.max(bars.bottom, ime.bottom);
            } else {
                top = insets.getSystemWindowInsetTop(); left = insets.getSystemWindowInsetLeft();
                right = insets.getSystemWindowInsetRight(); bottom = insets.getSystemWindowInsetBottom();
            }
            v.setPadding(left, top, right, bottom);
            return insets;
        });
        setContentView(root);
        if (Build.VERSION.SDK_INT >= 30) {
            // Light icons on the dark sea-blue bars.
            WindowInsetsController bars = getWindow().getInsetsController();
            if (bars != null) {
                bars.setSystemBarsAppearance(0, WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                        | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS);
            }
        }

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);

        // Only the bundled page stays in the WebView, so the bridge is never exposed to a website.
        web.setWebViewClient(new WebViewClient() {
            @Override
            public void doUpdateVisitedHistory(WebView view, String url, boolean isReload) {
                updateBack();
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (uri.toString().startsWith(HOME)) {
                    return false;
                }
                String scheme = uri.getScheme();
                Intent open = null;
                if ("https".equals(scheme) || "http".equals(scheme)) {
                    open = new Intent(Intent.ACTION_VIEW, uri);
                } else if ("mailto".equals(scheme)) {
                    open = new Intent(Intent.ACTION_SENDTO, uri);
                } else if ("tel".equals(scheme)) {
                    // Opens the dialer with the number filled in; the reader presses call themselves.
                    open = new Intent(Intent.ACTION_DIAL, uri);
                }
                if (open != null) {
                    try {
                        startActivity(open);
                    } catch (ActivityNotFoundException ignored) {
                        // No app can open this link, so the tap does nothing.
                    }
                }
                return true;
            }
        });
        web.addJavascriptInterface(new Bridge(this), "BHWNative");

        if (savedInstanceState != null) {
            web.restoreState(savedInstanceState);
        } else {
            web.loadUrl(urlFor(getIntent()));
        }

        if (Build.VERSION.SDK_INT >= 33
                && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            askForNotifications();
        }
        AlertWorker.schedule(this);
        AlertWorker.checkNow(this);
    }

    private void askForNotifications() {
        AlertWorker.prefs(this).edit().putBoolean(KEY_ASKED, true).apply();
        requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 1);
    }

    /** Asks Android when it can still show the prompt, otherwise opens this app's notification settings. */
    void turnOnNotifications() {
        boolean canPrompt = Build.VERSION.SDK_INT >= 33
                && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
                && (!AlertWorker.prefs(this).getBoolean(KEY_ASKED, false)
                || shouldShowRequestPermissionRationale(Manifest.permission.POST_NOTIFICATIONS));
        if (canPrompt) {
            askForNotifications();
        } else {
            startActivity(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                    .putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName()));
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        web.evaluateJavascript("window.bhwNotifyChanged&&window.bhwNotifyChanged()", null);
    }

    private String urlFor(Intent intent) {
        String report = intent == null ? null : intent.getStringExtra(EXTRA_REPORT);
        return report == null ? HOME : HOME + "#report-" + Uri.encode(report);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        if (intent.hasExtra(EXTRA_REPORT)) {
            web.loadUrl(urlFor(intent));
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        // Show the latest news whenever the app comes back to the screen.
        web.evaluateJavascript("window.bhwRefresh&&window.bhwRefresh();window.bhwNotifyChanged&&window.bhwNotifyChanged()", null);
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        web.saveState(outState);
    }

    /**
     * Back closes an open story or returns to the previous tab. On Android 13+ this uses the new back
     * callback, which apps targeting Android 16 must use; it is only registered while the page can go back,
     * so otherwise the system's own back-to-home animation runs.
     */
    private void updateBack() {
        if (Build.VERSION.SDK_INT < 33) {
            return;
        }
        if (backCallback == null) {
            backCallback = () -> {
                if (web.canGoBack()) {
                    web.goBack();
                }
            };
        }
        boolean want = web.canGoBack();
        if (want && !backRegistered) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, backCallback);
        } else if (!want && backRegistered) {
            getOnBackInvokedDispatcher().unregisterOnBackInvokedCallback(backCallback);
        }
        backRegistered = want;
    }

    @SuppressWarnings("deprecation")
    @Override
    public void onBackPressed() {
        if (web.canGoBack()) {
            web.goBack();
        } else {
            super.onBackPressed();
        }
    }

    /** Methods the page calls as window.BHWNative. */
    static final class Bridge {
        private final MainActivity activity;
        private final Context context;

        Bridge(MainActivity activity) {
            this.activity = activity;
            this.context = activity.getApplicationContext();
        }

        @JavascriptInterface
        public String getNotificationStatus() {
            return NotificationManagerCompat.from(context).areNotificationsEnabled() ? "on" : "off";
        }

        @JavascriptInterface
        public void requestNotifications() {
            activity.runOnUiThread(activity::turnOnNotifications);
        }

        @JavascriptInterface
        public void sendTestNotification() {
            AlertWorker.postTest(context);
        }

        @JavascriptInterface
        public String getFeedUrl() {
            return BuildConfig.FEED_URL;
        }

        @JavascriptInterface
        public int getVersionCode() {
            return BuildConfig.VERSION_CODE;
        }

        @JavascriptInterface
        public void setPrefs(String json) {
            AlertWorker.prefs(context).edit().putString(AlertWorker.KEY_PREFS, json).apply();
        }
    }
}
