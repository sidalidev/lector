package com.lector.app;

import android.annotation.SuppressLint;
import android.content.Context;
import android.content.pm.ApplicationInfo;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * One background pass: a hidden web view runs fond.js on the app's own origin,
 * so it uses the same non-exportable keys and the same code as the app, then
 * goes away. One pass at a time; a request during a pass runs another one after.
 * Main thread only.
 */
final class Fond {

    interface Fin { void fini(String code); }

    private static final String TAG = "LectorFond";
    private static final String HOTE = "localhost";
    private static final long MAX = 4L * 60 * 1000;

    private static Fond enCours;
    private static final List<Fin> attendent = new ArrayList<>();

    private final Context c;
    private final List<Fin> fins;
    private final Handler principal = new Handler(Looper.getMainLooper());
    private final Runnable tropLong = () -> finir("TIMEOUT");
    private WebView vue;
    private boolean termine;

    static void passer(Context c, Fin fin) {
        attendent.add(fin);
        if (enCours == null) suivant(c.getApplicationContext());
    }

    private static void suivant(Context c) {
        enCours = new Fond(c, new ArrayList<>(attendent));
        attendent.clear();
        enCours.lancer();
    }

    private Fond(Context c, List<Fin> fins) {
        this.c = c;
        this.fins = fins;
    }

    @SuppressLint({ "SetJavaScriptEnabled", "JavascriptInterface" })
    private void lancer() {
        try {
            vue = new WebView(c);
        } catch (Exception e) {
            // The system web view is being updated: the next check tries again.
            Log.w(TAG, "No web view: " + e.getMessage());
            finir("NO_WEBVIEW");
            return;
        }
        principal.postDelayed(tropLong, MAX);
        WebSettings s = vue.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        // Test relay on localhost, debug builds only (see DirectPlugin).
        if ((c.getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0) s.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        vue.addJavascriptInterface(this, "LectorFond");
        vue.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest q) {
                // The app's files; anything else is the relay, limited by the page's policy.
                return ("https://" + HOTE).equals(q.getUrl().getScheme() + "://" + q.getUrl().getAuthority()) ? fichier(q.getUrl().getPath()) : null;
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest q) {
                return true;
            }

            @Override
            public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
                finir("RENDERER");
                return true;
            }
        });
        vue.loadUrl("https://" + HOTE + "/fond.html");
    }

    private WebResourceResponse fichier(String chemin) {
        if (chemin != null && !chemin.contains("..")) {
            try {
                InputStream in = c.getAssets().open("public" + chemin);
                String type = chemin.endsWith(".js") ? "text/javascript" : chemin.endsWith(".html") ? "text/html" : chemin.endsWith(".css") ? "text/css" : "application/octet-stream";
                return new WebResourceResponse(type, "utf-8", in);
            } catch (IOException ignored) {
                // Not found, below.
            }
        }
        return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", null, new ByteArrayInputStream(new byte[0]));
    }

    @JavascriptInterface
    public String appareil() {
        return Coffre.appareil(c);
    }

    /** Ticks made on the widget, to write in their notes. */
    @JavascriptInterface
    public String coches() {
        return TachesWidget.coches(c).toString();
    }

    @JavascriptInterface
    public void fini(String json) {
        principal.post(() -> {
            if (termine) return;
            String code = "ERROR";
            try {
                JSONObject r = new JSONObject(json);
                code = r.optString("code", "ERROR");
                if ("OK".equals(code)) {
                    Coffre.prefs(c).edit().putInt("attente", r.optInt("attente", 0)).apply();
                    // Reminders of another vault (a local folder is open) are left alone.
                    String source = Rappels.source(c);
                    JSONArray l = r.optJSONArray("rappels");
                    if (l != null && Coffre.actif(c) && (source == null || source.equals("cloud://"))) {
                        Rappels.programmer(c, "cloud://", l);
                        JSONArray w = r.optJSONArray("widget");
                        if (w != null) TachesWidget.enregistrer(c, w);
                        JSONArray g = r.optJSONArray("listes");
                        if (g != null) TachesWidget.enregistrerGroupes(c, g);
                    }
                    // After the new lists: the ticked rows are gone from them already.
                    TachesWidget.cochesEcrites(c, r.optJSONArray("coches"));
                } else {
                    Log.i(TAG, code + " " + r.optString("detail"));
                }
            } catch (JSONException e) {
                code = "ERROR";
            }
            finir(code);
        });
    }

    private void finir(String code) {
        if (termine) return;
        termine = true;
        principal.removeCallbacks(tropLong);
        if (vue != null) {
            vue.removeJavascriptInterface("LectorFond");
            vue.destroy();
            vue = null;
        }
        enCours = null;
        Log.i(TAG, "Pass: " + code);
        for (Fin f : fins) f.fini(code);
        if (enCours == null && !attendent.isEmpty()) suivant(c);
    }
}
