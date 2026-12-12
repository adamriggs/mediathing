package org.mediathing.probe;

import android.graphics.Bitmap;
import android.media.MediaMetadata;
import android.util.Base64;
import java.io.ByteArrayOutputStream;
import java.security.MessageDigest;

/** Only embedded YouTube art; no URL fetching, no file retention. Encode on sender worker. */
final class NetworkArtwork {
    final String id, base64;
    private NetworkArtwork(String id, String base64) { this.id=id; this.base64=base64; }
    static Bitmap select(MediaMetadata m) {
        if (m==null) return null;
        try {
            Bitmap b=m.getBitmap(MediaMetadata.METADATA_KEY_ART);
            return b!=null && !b.isRecycled() && b.getWidth()>0 && b.getHeight()>0 ? b : null;
        } catch (RuntimeException e) { return null; }
    }
    static NetworkArtwork encode(Bitmap original) {
        if (original==null) return null;
        Bitmap scaled=null, software=null;
        try {
            // Hardware bitmaps cannot always be encoded/scaled directly. Copy only on the worker.
            Bitmap source=original;
            if (original.getConfig()==Bitmap.Config.HARDWARE) {
                software=original.copy(Bitmap.Config.ARGB_8888,false);
                if (software==null) return null;
                source=software;
            }
            double ratio=Math.min(1.0,320.0/Math.max(source.getWidth(),source.getHeight()));
            scaled=Bitmap.createScaledBitmap(source,Math.max(1,(int)Math.round(source.getWidth()*ratio)),Math.max(1,(int)Math.round(source.getHeight()*ratio)),true);
            ByteArrayOutputStream out=new ByteArrayOutputStream();
            if (!scaled.compress(Bitmap.CompressFormat.JPEG,78,out) || out.size()==0 || out.size()>65536) return null;
            byte[] bytes=out.toByteArray();
            StringBuilder id=new StringBuilder();
            for(byte b:MessageDigest.getInstance("SHA-256").digest(bytes)) id.append(String.format(java.util.Locale.ROOT,"%02x",b&255));
            return new NetworkArtwork(id.toString(),Base64.encodeToString(bytes,Base64.NO_WRAP));
        } catch (Exception e) { return null; }
        finally {
            if(scaled!=null && scaled!=original && scaled!=software) scaled.recycle();
            if(software!=null) software.recycle();
        }
    }
}
