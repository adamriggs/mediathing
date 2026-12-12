package org.mediathing.probe;

import android.content.Context;
import android.graphics.Bitmap;
import android.media.MediaMetadata;
import android.net.Uri;
import android.util.AtomicFile;
import org.json.JSONObject;
import org.json.JSONException;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.util.Locale;

/** Local-only artwork inventory; no URI dereferencing or network upload. */
final class ArtworkProbe {
    private static final String[] LABELS = {"displayIcon", "art", "albumArt"};
    private static final String[] BITMAPS = {MediaMetadata.METADATA_KEY_DISPLAY_ICON, MediaMetadata.METADATA_KEY_ART, MediaMetadata.METADATA_KEY_ALBUM_ART};
    private static final String[] URIS = {MediaMetadata.METADATA_KEY_DISPLAY_ICON_URI, MediaMetadata.METADATA_KEY_ART_URI, MediaMetadata.METADATA_KEY_ALBUM_ART_URI};
    private static AtomicFile preview(Context c) { return new AtomicFile(new File(c.getFilesDir(), "artwork-preview.jpg")); }
    static boolean consumePreviewRequest(Context c) {
        File request = new File(c.getFilesDir(), "artwork-request");
        if (!request.delete()) return false;
        preview(c).delete();
        return true;
    }
    static JSONObject describe(Context c, String pkg, MediaMetadata metadata, boolean export) throws JSONException {
        JSONObject result = new JSONObject();
        result.put("package", pkg);
        result.put("previewRequested", export);
        Bitmap selected = null;
        String source = null;
        for (int i = 0; i < LABELS.length; i++) {
            JSONObject entry = new JSONObject();
            result.put(LABELS[i], entry);
            try {
                Bitmap b = metadata == null ? null : metadata.getBitmap(BITMAPS[i]);
                if (b != null && !b.isRecycled() && b.getWidth() > 0 && b.getHeight() > 0) {
                    entry.put("width", b.getWidth()); entry.put("height", b.getHeight());
                    if (selected == null) { selected = b; source = LABELS[i]; }
                }
                String uri = metadata == null ? null : metadata.getString(URIS[i]);
                if (uri != null && !uri.isEmpty()) {
                    String scheme = Uri.parse(uri).getScheme();
                    scheme = scheme == null ? "other" : scheme.toLowerCase(Locale.ROOT);
                    // Never print a URL, authority, path, query, or unknown scheme.
                    entry.put("uriScheme", scheme.matches("https?|content|android.resource|file") ? scheme : "other");
                }
            } catch (RuntimeException e) { entry.put("unavailable", true); }
        }
        if (export) {
            result.put("preview", selected == null ? "no-bitmap" : writePreview(c, selected) ? "written" : "unavailable");
            if (selected != null) result.put("previewSource", source);
        }
        return result;
    }
    private static boolean writePreview(Context c, Bitmap original) {
        Bitmap scaled = null;
        AtomicFile file = preview(c);
        FileOutputStream out = null;
        try {
            double scale = Math.min(1.0, 320.0 / Math.max(original.getWidth(), original.getHeight()));
            int w = Math.max(1, (int) Math.round(original.getWidth() * scale));
            int h = Math.max(1, (int) Math.round(original.getHeight() * scale));
            scaled = Bitmap.createScaledBitmap(original, w, h, true);
            ByteArrayOutputStream bytes = new ByteArrayOutputStream();
            if (!scaled.compress(Bitmap.CompressFormat.JPEG, 82, bytes) || bytes.size() == 0 || bytes.size() > 128 * 1024) return false;
            out = file.startWrite(); bytes.writeTo(out); file.finishWrite(out); out = null;
            return true;
        } catch (Exception e) { if (out != null) file.failWrite(out); return false; }
        finally { if (scaled != null && scaled != original) scaled.recycle(); }
    }
}
