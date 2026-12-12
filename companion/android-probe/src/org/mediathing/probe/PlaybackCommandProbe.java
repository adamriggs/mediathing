package org.mediathing.probe;

import android.content.ComponentName;
import android.content.Context;
import android.media.MediaMetadata;
import android.media.session.MediaController;
import android.media.session.MediaSessionManager;
import android.media.session.PlaybackState;
import android.os.PowerManager;
import android.util.AtomicFile;
import org.json.JSONObject;
import java.io.File;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.List;
import java.util.Set;

/** One-shot commands from private debug storage only. No network command endpoint. */
final class PlaybackCommandProbe {
    static void consume(Context context, Set<String> supported) {
        File pending = new File(context.getFilesDir(), "playback-request.txt");
        File claimed = new File(context.getFilesDir(), "playback-claimed.txt");
        if (claimed.exists()) claimed.delete(); // Never replay a claimed command after a crash.
        if (!pending.renameTo(claimed)) return;
        String id = "unknown";
        JSONObject receipt = new JSONObject();
        try {
            long age = System.currentTimeMillis() - claimed.lastModified();
            if (claimed.length() > 256) throw new IllegalArgumentException("request-too-large");
            String[] fields = new String(Files.readAllBytes(claimed.toPath()), StandardCharsets.UTF_8).trim().split("\\s+");
            if (!claimed.delete()) throw new IllegalArgumentException("could-not-consume-request");
            if (fields.length != 3 || !fields[0].matches("[a-fA-F0-9-]{36}")) throw new IllegalArgumentException("invalid-request");
            id = fields[0];
            String pkg = fields[1], action = fields[2];
            receipt.put("package", pkg); receipt.put("action", action);
            if (age < -1000 || age > 15000) throw new IllegalArgumentException("expired-request");
            if (!supported.contains(pkg)) throw new IllegalArgumentException("unknown-package");
            PowerManager power = context.getSystemService(PowerManager.class);
            if (power == null || !power.isInteractive()) throw new IllegalArgumentException("tv-not-interactive");
            MediaSessionManager manager = context.getSystemService(MediaSessionManager.class);
            List<MediaController> sessions = manager.getActiveSessions(new ComponentName(context, MediaProbeService.class));
            // Refuse ambiguity, including a competing non-streaming media session.
            if (sessions.size() != 1 || !pkg.equals(sessions.get(0).getPackageName()))
                throw new IllegalArgumentException("expected-sole-active-session-not-found");
            MediaController c = sessions.get(0);
            PlaybackState p = c.getPlaybackState();
            if (p == null) throw new IllegalArgumentException("missing-playback-state");
            MediaMetadata m = c.getMetadata();
            long duration = m == null ? -1 : m.getLong(MediaMetadata.METADATA_KEY_DURATION);
            receipt.put("beforeState", p.getState()); receipt.put("beforePositionMs", p.getPosition()); receipt.put("actions", p.getActions());
            long target = PlaybackProbePolicy.plan(action, p.getState(), p.getActions(), p.getPosition(), duration);
            if (target >= 0) receipt.put("requestedPositionMs", target);
            MediaController.TransportControls controls = c.getTransportControls();
            // Dispatch only once. Return value is not confirmation of a playback change.
            try {
                if (action.equals("pause")) controls.pause();
                else if (action.equals("play")) controls.play();
                else controls.seekTo(target);
            } catch (RuntimeException e) { throw new IllegalStateException("dispatch-result-unknown", e); }
            receipt.put("result", "dispatched");
        } catch (IllegalArgumentException e) {
            try { receipt.put("result", "refused"); receipt.put("reason", e.getMessage()); } catch (Exception ignored) { }
        } catch (Exception e) {
            try { receipt.put("result", "error-execution-unknown"); receipt.put("reason", e.getClass().getSimpleName()); } catch (Exception ignored) { }
        } finally {
            claimed.delete();
            AtomicFile file = new AtomicFile(new File(context.getFilesDir(), "playback-receipt.json"));
            FileOutputStream out = null;
            try {
                receipt.put("id", id); receipt.put("capturedAtEpochMs", System.currentTimeMillis());
                out = file.startWrite(); out.write((receipt.toString(2) + "\n").getBytes(StandardCharsets.UTF_8)); file.finishWrite(out);
            } catch (Exception e) { if (out != null) file.failWrite(out); }
        }
    }
}
