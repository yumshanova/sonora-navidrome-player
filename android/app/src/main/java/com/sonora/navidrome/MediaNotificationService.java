package com.sonora.navidrome;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.media.MediaMetadata;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.SystemClock;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class MediaNotificationService extends Service {
    public static final String ACTION_UPDATE = "com.sonora.navidrome.action.UPDATE";
    public static final String ACTION_CLEAR = "com.sonora.navidrome.action.CLEAR";
    public static final String ACTION_TOGGLE = "com.sonora.navidrome.action.TOGGLE";
    public static final String ACTION_NEXT = "com.sonora.navidrome.action.NEXT";
    public static final String ACTION_PREV = "com.sonora.navidrome.action.PREV";
    public static final String ACTION_STOP = "com.sonora.navidrome.action.STOP";

    public static final String EXTRA_TITLE = "title";
    public static final String EXTRA_ARTIST = "artist";
    public static final String EXTRA_ALBUM = "album";
    public static final String EXTRA_ARTWORK_URL = "artworkUrl";
    public static final String EXTRA_DURATION_MS = "durationMs";
    public static final String EXTRA_POSITION_MS = "positionMs";
    public static final String EXTRA_IS_PLAYING = "isPlaying";

    private static final String CHANNEL_ID = "sonora_playback";
    private static final int NOTIFICATION_ID = 4533;

    private MediaSession mediaSession;
    private NotificationManager notificationManager;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final ExecutorService artExecutor = Executors.newSingleThreadExecutor();

    private String currentTitle = "";
    private String currentArtist = "";
    private String currentAlbum = "";
    private String currentArtworkUrl = "";
    private Bitmap currentBitmap = null;
    private long currentDurationMs = 0L;
    private long currentPositionMs = 0L;
    private boolean currentIsPlaying = false;
    private boolean isForeground = false;

    @Override
    public void onCreate() {
        super.onCreate();
        notificationManager = getSystemService(NotificationManager.class);
        ensureNotificationChannel();

        mediaSession = new MediaSession(this, "SonoraMediaSession");
        mediaSession.setCallback(new MediaSession.Callback() {
            @Override
            public void onPlay() {
                MainActivity.dispatchMediaCommand("play", -1);
            }

            @Override
            public void onPause() {
                MainActivity.dispatchMediaCommand("pause", -1);
            }

            @Override
            public void onSkipToNext() {
                MainActivity.dispatchMediaCommand("next", -1);
            }

            @Override
            public void onSkipToPrevious() {
                MainActivity.dispatchMediaCommand("prev", -1);
            }

            @Override
            public void onStop() {
                MainActivity.dispatchMediaCommand("stop", -1);
            }

            @Override
            public void onSeekTo(long pos) {
                MainActivity.dispatchMediaCommand("seek", Math.max(0L, pos) / 1000.0);
            }
        });
        mediaSession.setActive(true);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null || intent.getAction() == null) {
            return START_NOT_STICKY;
        }

        String action = intent.getAction();
        switch (action) {
            case ACTION_TOGGLE:
                MainActivity.dispatchMediaCommand("toggle", -1);
                return START_NOT_STICKY;
            case ACTION_NEXT:
                MainActivity.dispatchMediaCommand("next", -1);
                return START_NOT_STICKY;
            case ACTION_PREV:
                MainActivity.dispatchMediaCommand("prev", -1);
                return START_NOT_STICKY;
            case ACTION_STOP:
                MainActivity.dispatchMediaCommand("stop", -1);
                clearPlaybackNotification();
                return START_NOT_STICKY;
            case ACTION_CLEAR:
                clearPlaybackNotification();
                return START_NOT_STICKY;
            case ACTION_UPDATE: {
                String title = safeStr(intent.getStringExtra(EXTRA_TITLE));
                String artist = safeStr(intent.getStringExtra(EXTRA_ARTIST));
                String album = safeStr(intent.getStringExtra(EXTRA_ALBUM));
                String artUrl = safeStr(intent.getStringExtra(EXTRA_ARTWORK_URL));
                long durMs = Math.max(0L, intent.getLongExtra(EXTRA_DURATION_MS, 0L));
                long posMs = Math.max(0L, intent.getLongExtra(EXTRA_POSITION_MS, 0L));
                boolean playing = intent.getBooleanExtra(EXTRA_IS_PLAYING, false);

                if (title.isEmpty()) {
                    clearPlaybackNotification();
                    return START_NOT_STICKY;
                }

                currentTitle = title;
                currentArtist = artist.isEmpty() ? "Unknown Artist" : artist;
                currentAlbum = album;
                currentDurationMs = durMs;
                currentPositionMs = posMs;
                currentIsPlaying = playing;

                if (!artUrl.equals(currentArtworkUrl)) {
                    currentArtworkUrl = artUrl;
                    currentBitmap = null;
                    if (!artUrl.isEmpty()) {
                        fetchArtworkAsync(artUrl);
                    }
                }

                updateSessionAndNotification();
                return START_STICKY;
            }
            default:
                return START_NOT_STICKY;
        }
    }

    private void ensureNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && notificationManager != null) {
            NotificationChannel existing = notificationManager.getNotificationChannel(CHANNEL_ID);
            if (existing == null) {
                NotificationChannel channel = new NotificationChannel(
                    CHANNEL_ID,
                    "Now Playing",
                    NotificationManager.IMPORTANCE_LOW
                );
                channel.setDescription("Playback controls and currently playing track");
                channel.setShowBadge(false);
                channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
                notificationManager.createNotificationChannel(channel);
            }
        }
    }

    private void fetchArtworkAsync(final String targetUrl) {
        artExecutor.execute(() -> {
            Bitmap loaded = null;
            HttpURLConnection conn = null;
            try {
                URL url = new URL(targetUrl);
                conn = (HttpURLConnection) url.openConnection();
                conn.setConnectTimeout(6000);
                conn.setReadTimeout(8000);
                conn.setInstanceFollowRedirects(true);
                if (conn.getResponseCode() >= 200 && conn.getResponseCode() < 300) {
                    try (InputStream is = conn.getInputStream()) {
                        loaded = BitmapFactory.decodeStream(is);
                    }
                }
            } catch (Exception ignored) {
                loaded = null;
            } finally {
                if (conn != null) conn.disconnect();
            }

            final Bitmap finalBitmap = loaded;
            mainHandler.post(() -> {
                if (targetUrl.equals(currentArtworkUrl) && finalBitmap != null && !currentTitle.isEmpty()) {
                    currentBitmap = finalBitmap;
                    updateSessionAndNotification();
                }
            });
        });
    }

    private void updateSessionAndNotification() {
        if (mediaSession == null) return;

        long actions =
            PlaybackState.ACTION_PLAY |
            PlaybackState.ACTION_PAUSE |
            PlaybackState.ACTION_PLAY_PAUSE |
            PlaybackState.ACTION_SKIP_TO_NEXT |
            PlaybackState.ACTION_SKIP_TO_PREVIOUS |
            PlaybackState.ACTION_SEEK_TO |
            PlaybackState.ACTION_STOP;

        int stateCode = currentIsPlaying ? PlaybackState.STATE_PLAYING : PlaybackState.STATE_PAUSED;
        float speed = currentIsPlaying ? 1.0f : 0.0f;

        PlaybackState playbackState = new PlaybackState.Builder()
            .setActions(actions)
            .setState(stateCode, currentPositionMs, speed, SystemClock.elapsedRealtime())
            .build();
        mediaSession.setPlaybackState(playbackState);

        MediaMetadata.Builder metaBuilder = new MediaMetadata.Builder()
            .putString(MediaMetadata.METADATA_KEY_TITLE, currentTitle)
            .putString(MediaMetadata.METADATA_KEY_ARTIST, currentArtist)
            .putString(MediaMetadata.METADATA_KEY_ALBUM, currentAlbum)
            .putLong(MediaMetadata.METADATA_KEY_DURATION, currentDurationMs);
        if (currentBitmap != null) {
            metaBuilder.putBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART, currentBitmap);
        }
        mediaSession.setMetadata(metaBuilder.build());
        mediaSession.setActive(true);

        Notification notification = buildNotification();
        if (currentIsPlaying) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                startForeground(
                    NOTIFICATION_ID,
                    notification,
                    ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK
                );
            } else {
                startForeground(NOTIFICATION_ID, notification);
            }
            isForeground = true;
        } else {
            if (isForeground) {
                stopForeground(STOP_FOREGROUND_DETACH);
                isForeground = false;
            }
            if (notificationManager != null) {
                notificationManager.notify(NOTIFICATION_ID, notification);
            }
        }
    }

    private Notification buildNotification() {
        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent contentIntent = PendingIntent.getActivity(
            this,
            0,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        PendingIntent prevIntent = serviceActionIntent(ACTION_PREV, 1);
        PendingIntent toggleIntent = serviceActionIntent(ACTION_TOGGLE, 2);
        PendingIntent nextIntent = serviceActionIntent(ACTION_NEXT, 3);
        PendingIntent deleteIntent = serviceActionIntent(ACTION_STOP, 4);

        Notification.Builder builder = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
            ? new Notification.Builder(this, CHANNEL_ID)
            : new Notification.Builder(this);

        builder
            .setSmallIcon(R.drawable.ic_stat_sonora)
            .setContentTitle(currentTitle)
            .setContentText(currentArtist)
            .setSubText(currentAlbum.isEmpty() ? null : currentAlbum)
            .setContentIntent(contentIntent)
            .setDeleteIntent(deleteIntent)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setOngoing(currentIsPlaying)
            .setShowWhen(false)
            .addAction(
                new Notification.Action.Builder(
                    R.drawable.ic_notif_prev,
                    "Previous",
                    prevIntent
                ).build()
            )
            .addAction(
                new Notification.Action.Builder(
                    currentIsPlaying ? R.drawable.ic_notif_pause : R.drawable.ic_notif_play,
                    currentIsPlaying ? "Pause" : "Play",
                    toggleIntent
                ).build()
            )
            .addAction(
                new Notification.Action.Builder(
                    R.drawable.ic_notif_next,
                    "Next",
                    nextIntent
                ).build()
            )
            .setStyle(
                new Notification.MediaStyle()
                    .setMediaSession(mediaSession.getSessionToken())
                    .setShowActionsInCompactView(0, 1, 2)
            );

        if (currentBitmap != null) {
            builder.setLargeIcon(currentBitmap);
        }

        return builder.build();
    }

    private PendingIntent serviceActionIntent(String action, int requestCode) {
        Intent intent = new Intent(this, MediaNotificationService.class);
        intent.setAction(action);
        return PendingIntent.getService(
            this,
            requestCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }

    private void clearPlaybackNotification() {
        currentTitle = "";
        currentIsPlaying = false;
        if (mediaSession != null) {
            mediaSession.setPlaybackState(
                new PlaybackState.Builder()
                    .setState(PlaybackState.STATE_STOPPED, 0L, 0.0f)
                    .build()
            );
            mediaSession.setActive(false);
        }
        stopForeground(STOP_FOREGROUND_REMOVE);
        isForeground = false;
        if (notificationManager != null) {
            notificationManager.cancel(NOTIFICATION_ID);
        }
        stopSelf();
    }

    @Override
    public void onTaskRemoved(Intent rootIntent) {
        clearPlaybackNotification();
        super.onTaskRemoved(rootIntent);
    }

    @Override
    public void onDestroy() {
        artExecutor.shutdownNow();
        if (mediaSession != null) {
            mediaSession.release();
            mediaSession = null;
        }
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    private static String safeStr(String value) {
        return value == null ? "" : value;
    }
}
