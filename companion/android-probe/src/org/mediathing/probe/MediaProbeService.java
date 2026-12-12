package org.mediathing.probe;

import android.content.ComponentName;
import android.media.MediaMetadata;
import android.media.session.MediaController;
import android.media.session.MediaSessionManager;
import android.media.session.PlaybackState;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import android.service.notification.NotificationListenerService;
import android.util.AtomicFile;
import org.json.JSONArray;
import org.json.JSONObject;
import org.json.JSONException;
import java.io.File;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;

/** Local diagnostic snapshots and optional authenticated LAN reporting. No notification contents or playback commands; local artwork diagnostics. */
public final class MediaProbeService extends NotificationListenerService {
    private static final Set<String> SUPPORTED = new HashSet<>(Arrays.asList(
        "com.plexapp.android", "com.google.android.youtube.tv", "com.netflix.ninja",
        "com.apple.atve.androidtv.appletv", "com.amazon.amazonvideo.livingroom", "com.disney.disneyplus"));
    private final Handler handler = new Handler(Looper.getMainLooper());
    private boolean connected;
    private SnapshotSender sender;
    private final Runnable tick = new Runnable() {
        @Override public void run() {
            if (!connected) return;
            capture();
            if (connected) handler.postDelayed(this, 3000);
        }
    };
    private AtomicFile snapshotFile() { return new AtomicFile(new File(getFilesDir(), "latest.json")); }
    @Override public void onListenerConnected() {
        super.onListenerConnected();
        connected = true;
        if (sender == null) sender = new SnapshotSender(this);
        handler.removeCallbacks(tick);
        handler.post(tick);
    }
    @Override public void onListenerDisconnected() {
        stopCapture();
        super.onListenerDisconnected();
    }
    @Override public void onDestroy() { stopCapture(); super.onDestroy(); }
    private void stopCapture() {
        connected = false;
        if (sender != null) { sender.close(); sender = null; }
        handler.removeCallbacks(tick);
        snapshotFile().delete();
    }
    private static Object text(MediaMetadata m, String key) {
        if (m == null) return JSONObject.NULL;
        CharSequence value = m.getText(key);
        return value == null || value.length() == 0 ? JSONObject.NULL : value.toString();
    }
    private static Object duration(MediaMetadata m) {
        if (m == null || !m.containsKey(MediaMetadata.METADATA_KEY_DURATION)) return JSONObject.NULL;
        long value = m.getLong(MediaMetadata.METADATA_KEY_DURATION);
        return value > 0 ? value : JSONObject.NULL;
    }
    private JSONObject session(MediaController c, JSONArray artwork, boolean export, android.graphics.Bitmap[] image) throws JSONException {
        JSONObject s = new JSONObject();
        s.put("package", c.getPackageName());
        try {
            PlaybackState p = c.getPlaybackState();
            MediaMetadata m = c.getMetadata();
            try { artwork.put(ArtworkProbe.describe(this, c.getPackageName(), m, export)); } catch (RuntimeException | JSONException ignored) { /* Artwork cannot interrupt playback reporting. */ }
            if (image != null && "com.google.android.youtube.tv".equals(c.getPackageName()) && p != null && (p.getState()==2 || p.getState()==3)) image[0]=NetworkArtwork.select(m);
            s.put("state", p == null ? JSONObject.NULL : p.getState());
            s.put("positionMs", p == null || p.getPosition() < 0 ? JSONObject.NULL : p.getPosition());
            s.put("speed", p == null || Float.isNaN(p.getPlaybackSpeed()) || Float.isInfinite(p.getPlaybackSpeed()) ? JSONObject.NULL : p.getPlaybackSpeed());
            s.put("updatedElapsedMs", p == null ? JSONObject.NULL : p.getLastPositionUpdateTime());
            s.put("actions", p == null ? JSONObject.NULL : p.getActions());
            s.put("title", text(m, MediaMetadata.METADATA_KEY_TITLE));
            s.put("displayTitle", text(m, MediaMetadata.METADATA_KEY_DISPLAY_TITLE));
            s.put("displaySubtitle", text(m, MediaMetadata.METADATA_KEY_DISPLAY_SUBTITLE));
            s.put("artist", text(m, MediaMetadata.METADATA_KEY_ARTIST));
            s.put("album", text(m, MediaMetadata.METADATA_KEY_ALBUM));
            s.put("durationMs", duration(m));
            s.put("metadataPresent", m != null);
        } catch (RuntimeException e) { s.put("error", e.getClass().getSimpleName()); }
        return s;
    }
    private void capture() {
        JSONObject root = new JSONObject();
        try {
            root.put("schema", 1);
            root.put("capturedAtEpochMs", System.currentTimeMillis());
            root.put("capturedElapsedMs", SystemClock.elapsedRealtime());
            PowerManager power = getSystemService(PowerManager.class);
            root.put("interactive", power == null ? JSONObject.NULL : power.isInteractive());
            JSONArray sessions = new JSONArray();
            root.put("sessions", sessions);
            JSONArray artwork = new JSONArray();
            android.graphics.Bitmap[] image = new android.graphics.Bitmap[1];
            boolean export = ArtworkProbe.consumePreviewRequest(this) && root.optBoolean("interactive");
            try {
                MediaSessionManager manager = getSystemService(MediaSessionManager.class);
                java.util.List<MediaController> active = manager.getActiveSessions(new ComponentName(this, MediaProbeService.class));
                for (MediaController c : active) {
                    if (SUPPORTED.contains(c.getPackageName())) sessions.put(session(c, artwork, export && active.size() == 1, root.optBoolean("interactive") && active.size()==1 ? image : null));
                }
                root.put("access", "ok");
            } catch (RuntimeException e) { root.put("access", e.getClass().getSimpleName()); }
            if (sender != null && "ok".equals(root.optString("access"))) sender.offer(root.toString(), image[0]);
            // The sender above has already serialized the existing network schema.
            root.put("artwork", artwork);
            AtomicFile file = snapshotFile();
            FileOutputStream out = null;
            try {
                out = file.startWrite();
                out.write((root.toString(2) + "\n").getBytes(StandardCharsets.UTF_8));
                file.finishWrite(out);
            } catch (Exception e) { if (out != null) file.failWrite(out); }
        } catch (JSONException ignored) { /* Leave previous timestamped sample; never log titles. */ }
    }
}
