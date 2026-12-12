package org.mediathing.probe;

import android.content.Context;
import android.graphics.Bitmap;
import org.json.JSONObject;
import java.io.File;
import java.io.FileInputStream;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

/** One bounded in-flight upload; no queue, no playback actions, no credential logging. */
final class SnapshotSender {
    private final Context context;
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private final AtomicBoolean busy = new AtomicBoolean(false);
    private volatile boolean closed;
    private String sentArtworkId;
    SnapshotSender(Context context) { this.context = context.getApplicationContext(); }
    void offer(String snapshot, Bitmap bitmap) {
        if (closed || !busy.compareAndSet(false, true)) return;
        try { worker.execute(() -> { try { if (!closed) send(snapshot, bitmap); } finally { busy.set(false); } }); }
        catch (RuntimeException e) { busy.set(false); }
    }
    void close() { closed = true; worker.shutdownNow(); }
    private static boolean privateIpv4(String ip) {
        if (ip == null || !ip.matches("[0-9]{1,3}(\\.[0-9]{1,3}){3}")) return false;
        String[] parts = ip.split("\\.");
        int[] p = new int[4];
        for (int i=0;i<4;i++) { p[i]=Integer.parseInt(parts[i]); if (p[i]>255 || !parts[i].equals(Integer.toString(p[i]))) return false; }
        return p[0]==10 || (p[0]==172 && p[1]>=16 && p[1]<=31) || (p[0]==192 && p[1]==168);
    }
    private void send(String snapshot, Bitmap bitmap) {
        HttpURLConnection connection = null;
        try {
            File f = new File(context.getFilesDir(), "gateway.conf");
            if (!f.isFile() || f.length()>256) return;
            String ip, token;
            try (BufferedReader r = new BufferedReader(new InputStreamReader(new FileInputStream(f), StandardCharsets.UTF_8))) {
                ip=r.readLine(); token=r.readLine();
                if (r.readLine()!=null) return;
            }
            if (!privateIpv4(ip) || token==null || !token.matches("[a-f0-9]{64}") || closed) return;
            if (snapshot.getBytes(StandardCharsets.UTF_8).length>16000) return;
            NetworkArtwork art=NetworkArtwork.encode(bitmap);
            JSONObject payload=new JSONObject(snapshot);
            boolean withArtwork=art!=null && !art.id.equals(sentArtworkId);
            if (art!=null) {
                payload.put("artworkId",art.id);
                if(withArtwork) payload.put("artworkJpeg",art.base64);
            } else sentArtworkId=null;
            byte[] bytes=payload.toString().getBytes(StandardCharsets.UTF_8);
            if (bytes.length>(withArtwork?110000:16384)) return;
            connection=(HttpURLConnection)new URL("http://"+ip+":8787/api/companion/"+(withArtwork?"snapshot-artwork":"snapshot")).openConnection(java.net.Proxy.NO_PROXY);
            connection.setInstanceFollowRedirects(false);
            connection.setConnectTimeout(2000); connection.setReadTimeout(2000);
            connection.setRequestMethod("POST"); connection.setDoOutput(true);
            connection.setRequestProperty("Authorization", "Bearer "+token);
            connection.setRequestProperty("Content-Type", "application/json");
            connection.setFixedLengthStreamingMode(bytes.length);
            try (OutputStream out=connection.getOutputStream()) { out.write(bytes); }
            int code=connection.getResponseCode();
            // After a gateway restart the next normal snapshot asks for the image again.
            if(code==200 && art!=null && !"1".equals(connection.getHeaderField("X-MediaThing-Artwork-Needed"))) sentArtworkId=art.id;
            else sentArtworkId=null;
        } catch (Exception ignored) { /* No credentials or titles in logs. */ }
        finally { if (connection!=null) connection.disconnect(); }
    }
}
