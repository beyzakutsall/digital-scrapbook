package com.beyza.scrapbook;

import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Bundle;
import android.provider.OpenableColumns;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;

/**
 * Receives images shared from other apps (Canva, Photos, Files, Pinterest…).
 * Each image is copied into the app's private "scrapbook/inbox" folder; the web
 * layer picks them up on resume and files them in the inventory under "Shared".
 */
public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        handleShare(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        handleShare(intent);
    }

    private void handleShare(Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();
        String type = intent.getType();
        if (type == null) return;
        // Which app shared it? Used to file Canva / Pinterest items in their own folders.
        String from = "";
        try {
            if (getReferrer() != null && getReferrer().getHost() != null) from = getReferrer().getHost().toLowerCase();
        } catch (Exception ignored) { }
        String tag = from.contains("canva") ? "canva" : from.contains("pinterest") ? "pinterest" : "shared";
        if (Intent.ACTION_SEND.equals(action) && type.startsWith("text/")) {
            // Shared links (Pinterest pins, web pages): the web layer fetches the image.
            String text = intent.getStringExtra(Intent.EXTRA_TEXT);
            if (text == null || !text.contains("http")) return;
            File inbox = new File(getFilesDir(), "scrapbook/inbox");
            inbox.mkdirs();
            try (OutputStream out = new FileOutputStream(new File(inbox, tag + "~" + System.currentTimeMillis() + ".link"))) {
                out.write(text.getBytes("UTF-8"));
            } catch (Exception ignored) { }
            if (getBridge() != null) getBridge().triggerWindowJSEvent("scrapbookInbox");
            intent.setAction(Intent.ACTION_MAIN);
            return;
        }
        if (!type.startsWith("image/")) return;
        ArrayList<Uri> uris = new ArrayList<>();
        if (Intent.ACTION_SEND.equals(action)) {
            Uri u = intent.getParcelableExtra(Intent.EXTRA_STREAM);
            if (u != null) uris.add(u);
        } else if (Intent.ACTION_SEND_MULTIPLE.equals(action)) {
            ArrayList<Uri> list = intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM);
            if (list != null) uris.addAll(list);
        }
        if (uris.isEmpty()) return;
        File inbox = new File(getFilesDir(), "scrapbook/inbox");
        inbox.mkdirs();
        long stamp = System.currentTimeMillis();
        int i = 0;
        for (Uri u : uris) {
            String name = displayName(u);
            if (name == null) name = "shared-" + stamp + "-" + i + ".png";
            name = tag + "~" + stamp + "_" + (i++) + "_" + name.replaceAll("[^A-Za-z0-9._ -]", "_");
            try (InputStream in = getContentResolver().openInputStream(u);
                 OutputStream out = new FileOutputStream(new File(inbox, name))) {
                if (in == null) continue;
                byte[] buf = new byte[64 * 1024];
                int n;
                while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            } catch (Exception ignored) {
                // a single unreadable item shouldn't block the rest
            }
        }
        // Tell the web layer new items arrived (it also checks on every resume).
        if (getBridge() != null) {
            getBridge().triggerWindowJSEvent("scrapbookInbox");
        }
        intent.setAction(Intent.ACTION_MAIN);
    }

    private String displayName(Uri uri) {
        try (Cursor c = getContentResolver().query(uri, null, null, null, null)) {
            if (c != null && c.moveToFirst()) {
                int idx = c.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                if (idx >= 0) return c.getString(idx);
            }
        } catch (Exception ignored) { }
        return null;
    }
}
