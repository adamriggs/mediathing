package org.mediathing.probe;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;
import android.provider.Settings;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

public final class MainActivity extends Activity {
    @Override public void onCreate(Bundle saved) {
        super.onCreate(saved);
        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        int pad = (int)(32 * getResources().getDisplayMetrics().density);
        layout.setPadding(pad, pad, pad, pad);
        TextView title = new TextView(this);
        title.setTextSize(28);
        title.setText("MediaThing — MediaSession probe");
        layout.addView(title);
        TextView detail = new TextView(this);
        detail.setTextSize(18);
        detail.setText("Diagnostic only. Grant notification access to inspect supported media sessions. "
            + "While enabled, the latest snapshot is kept in private app storage. "
            + "No notification content is read. Local artwork diagnostics are available through private app storage. Playback command dispatch is disabled. If configured, the latest snapshot is sent to your private LAN gateway. "
            + "Return to your streaming app, then inspect the snapshot using ADB or the gateway. "
            + "Revoke access or uninstall after testing.");
        layout.addView(detail);
        Button settings = new Button(this);
        settings.setText("Open notification access settings");
        settings.setOnClickListener(v -> {
            try { startActivity(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)); }
            catch (RuntimeException e) { detail.setText("Settings screen unavailable. Open notification access manually."); }
        });
        layout.addView(settings);
        setContentView(layout);
        settings.requestFocus();
    }
}
