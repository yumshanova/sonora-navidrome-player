package com.sonora.navidrome;

import android.Manifest;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.activity.OnBackPressedCallback;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import java.lang.ref.WeakReference;

public class MainActivity extends BridgeActivity {
    private static WeakReference<MainActivity> activeInstance = new WeakReference<>(null);

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        activeInstance = new WeakReference<>(this);

        getWindow().setStatusBarColor(Color.parseColor("#0b0e14"));
        getWindow().setNavigationBarColor(Color.parseColor("#0b0e14"));
        WindowInsetsControllerCompat controller =
            WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        if (controller != null) {
            controller.setAppearanceLightStatusBars(false);
            controller.setAppearanceLightNavigationBars(false);
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (
                ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
                    != PackageManager.PERMISSION_GRANTED
            ) {
                ActivityCompat.requestPermissions(
                    this,
                    new String[] { Manifest.permission.POST_NOTIFICATIONS },
                    1001
                );
            }
        }

        if (this.bridge != null && this.bridge.getWebView() != null) {
            WebView webView = this.bridge.getWebView();
            WebSettings settings = webView.getSettings();
            settings.setMediaPlaybackRequiresUserGesture(false);
            settings.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
            webView.addJavascriptInterface(new SonoraAndroidBridge(), "sonoraAndroid");
        }

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView webView = bridge != null ? bridge.getWebView() : null;
                if (webView == null) {
                    moveTaskToBack(true);
                    return;
                }
                webView.evaluateJavascript(
                    "(function(){try{return window.__sonoraHandleBack?Boolean(window.__sonoraHandleBack()):false;}catch(e){return false;}})()",
                    value -> {
                        if (!"true".equals(value)) {
                            moveTaskToBack(true);
                        }
                    }
                );
            }
        });
    }

    @Override
    public void onDestroy() {
        MainActivity current = activeInstance.get();
        if (current == this) {
            activeInstance.clear();
        }
        super.onDestroy();
    }

    public static void dispatchMediaCommand(String command, double seekSec) {
        MainActivity activity = activeInstance.get();
        if (activity == null || activity.isFinishing() || activity.isDestroyed()) {
            return;
        }
        activity.runOnUiThread(() -> {
            WebView webView = activity.bridge != null ? activity.bridge.getWebView() : null;
            if (webView == null) return;
            String safeCmd = command.replace("'", "");
            webView.evaluateJavascript(
                "if(window.__sonoraMediaCommand){window.__sonoraMediaCommand('" + safeCmd + "'," + seekSec + ");}",
                null
            );
        });
    }

    private final class SonoraAndroidBridge {
        @JavascriptInterface
        public void updateMediaState(
            String title,
            String artist,
            String album,
            String artworkUrl,
            double durationSec,
            double currentTimeSec,
            boolean isPlaying
        ) {
            Intent intent = new Intent(MainActivity.this, MediaNotificationService.class);
            intent.setAction(MediaNotificationService.ACTION_UPDATE);
            intent.putExtra(MediaNotificationService.EXTRA_TITLE, title);
            intent.putExtra(MediaNotificationService.EXTRA_ARTIST, artist);
            intent.putExtra(MediaNotificationService.EXTRA_ALBUM, album);
            intent.putExtra(MediaNotificationService.EXTRA_ARTWORK_URL, artworkUrl);
            intent.putExtra(
                MediaNotificationService.EXTRA_DURATION_MS,
                Math.max(0L, Math.round(durationSec * 1000.0))
            );
            intent.putExtra(
                MediaNotificationService.EXTRA_POSITION_MS,
                Math.max(0L, Math.round(currentTimeSec * 1000.0))
            );
            intent.putExtra(MediaNotificationService.EXTRA_IS_PLAYING, isPlaying);

            try {
                if (isPlaying) {
                    ContextCompat.startForegroundService(MainActivity.this, intent);
                } else {
                    startService(intent);
                }
            } catch (Exception ignored) {
                // Ignore if background service start is restricted while paused
            }
        }

        @JavascriptInterface
        public void clearMediaState() {
            try {
                Intent intent = new Intent(MainActivity.this, MediaNotificationService.class);
                intent.setAction(MediaNotificationService.ACTION_CLEAR);
                startService(intent);
            } catch (Exception ignored) {
                // Ignore if service is not running
            }
        }
    }
}
