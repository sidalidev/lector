package com.lector.app;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.net.ConnectivityManager;
import android.net.Network;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import android.util.Log;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;
import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/**
 * Live sync with the app closed. A foreground service holds one connection to
 * the relay (GET /v1/chain/stream) and runs a background pass (Fond) when
 * another device writes, when the network comes back, and when the manifest
 * changed while the phone was unreachable.
 *
 * Battery: the relay pings every 4 minutes (X-Lector-Ping); the check after a
 * reconnection is a conditional request (304 without a body). Thread timers
 * stop while the processor sleeps, so a watchdog alarm checks the connection.
 */
public class SyncService extends Service {

    static final String VERIFIER = "com.lector.app.VERIFIER";
    static final String RECONNECTER = "com.lector.app.RECONNECTER";
    /** Ticks made on the widget: a pass writes them soon. */
    static final String COCHES = "com.lector.app.COCHES";

    private static final String TAG = "LectorSync";
    private static final String CANAL = "live";
    private static final int NOTIF = 7300;
    private static final int PING_S = 240;
    /** Two pings missed: the connection is dead. */
    private static final long SILENCE_MAX = 9L * 60 * 1000;
    private static final long GARDE = 10L * 60 * 1000;
    private static final long REGROUPER = 1200;

    /** The app is on screen: its own page follows the stream. */
    static volatile boolean auPremierPlan;
    private static volatile boolean manque;
    private static volatile SyncService instance;

    private final Handler principal = new Handler(Looper.getMainLooper());
    private final Object signal = new Object();
    private volatile boolean arret;
    private volatile boolean reveille;
    private volatile boolean reseau = true;
    private volatile long dernierOctet;
    private volatile HttpURLConnection connexion;
    private volatile String etagVu;
    private boolean demarre;
    private Network reseauActuel;
    private PowerManager.WakeLock verrou;
    private final Runnable passage = this::passer;

    private final ConnectivityManager.NetworkCallback suiviReseau = new ConnectivityManager.NetworkCallback() {
        @Override
        public void onAvailable(Network n) {
            principal.post(() -> {
                boolean change = !n.equals(reseauActuel);
                boolean premier = reseauActuel == null && connexion != null;
                reseauActuel = n;
                reseau = true;
                if (change && !premier) reconnecter();
                else reveiller();
            });
        }

        @Override
        public void onLost(Network n) {
            principal.post(() -> {
                if (!n.equals(reseauActuel)) return;
                reseauActuel = null;
                reseau = false;
                couper();
            });
        }
    };

    static boolean vivant() {
        return instance != null;
    }

    static void demarrer(Context c, String action) {
        if (!Coffre.actif(c)) return;
        try {
            ContextCompat.startForegroundService(c, new Intent(c, SyncService.class).setAction(action));
        } catch (Exception e) {
            // Refused from the background: FilSync and the next alarm try again.
            Log.w(TAG, "Service start refused: " + e.getMessage());
            garde(c);
        }
    }

    /** The chain is left, erased or renewed: nothing stays. */
    static void oublier(Context c) {
        Coffre.oublier(c);
        FilSync.annuler(c);
        c.getSystemService(AlarmManager.class).cancel(intentionGarde(c));
        Rappels.oublier(c, "cloud://");
        c.stopService(new Intent(c, SyncService.class));
    }

    /**
     * A task ticked on the widget: the next pass, grouped with the ticks that
     * follow, writes it in its note. With the app on screen, the app does.
     */
    static void ecrireCoches(Context c) {
        SyncService s = instance;
        if (s != null) s.principal.post(() -> s.demanderPassage(REGROUPER));
        else demarrer(c, COCHES);
    }

    /** Back in the background: catch up with what arrived while on screen. */
    static void quittePremierPlan(Context c) {
        SyncService s = instance;
        if (s != null && manque) s.demanderPassage(3000);
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public void onCreate() {
        super.onCreate();
        try {
            if (Build.VERSION.SDK_INT >= 34) startForeground(NOTIF, notification(), ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
            else startForeground(NOTIF, notification());
        } catch (Exception e) {
            Log.w(TAG, "Cannot go to the foreground: " + e.getMessage());
            garde(this);
            stopSelf();
            return;
        }
        if (!Coffre.actif(this)) {
            stopSelf();
            return;
        }
        demarre = true;
        instance = this;
        verrou = getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "lector:sync");
        verrou.setReferenceCounted(false);
        ConnectivityManager cm = getSystemService(ConnectivityManager.class);
        reseau = cm.getActiveNetwork() != null;
        cm.registerDefaultNetworkCallback(suiviReseau);
        dernierOctet = SystemClock.elapsedRealtime();
        Thread t = new Thread(this::boucle, "lector-direct");
        t.setDaemon(true);
        t.start();
        garde(this);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (!demarre) return START_NOT_STICKY;
        if (!Coffre.actif(this)) {
            stopSelf();
            return START_NOT_STICKY;
        }
        String a = intent == null ? null : intent.getAction();
        if (RECONNECTER.equals(a)) {
            etagVu = null;
            reconnecter();
        } else if (COCHES.equals(a)) {
            demanderPassage(REGROUPER);
        } else if (VERIFIER.equals(a)) {
            garde(this);
            if (SystemClock.elapsedRealtime() - dernierOctet > SILENCE_MAX) reconnecter();
            else reveiller();
        }
        return START_STICKY;
    }

    @Override
    public void onDestroy() {
        if (demarre) {
            instance = null;
            arret = true;
            principal.removeCallbacksAndMessages(null);
            try {
                getSystemService(ConnectivityManager.class).unregisterNetworkCallback(suiviReseau);
            } catch (Exception ignored) {
                // Already gone.
            }
            couper();
            reveiller();
            if (verrou.isHeld()) verrou.release();
        }
        super.onDestroy();
    }

    // --- Connection (its own thread) ---

    private void boucle() {
        long recul = 1000;
        while (!arret) {
            if (!reseau) {
                attendre(GARDE);
                continue;
            }
            boolean ouverte = false;
            try {
                tenir(30_000);
                ouverte = ecouter();
            } catch (Refus r) {
                if (r.status == 403 || r.status == 404) {
                    // The chain no longer exists: the app will say so when it opens.
                    Log.i(TAG, "Chain refused: " + r.status);
                    principal.post(() -> {
                        FilSync.annuler(this);
                        getSystemService(AlarmManager.class).cancel(intentionGarde(this));
                        stopSelf();
                    });
                    return;
                }
                recul = Math.max(recul, r.attendre);
            } catch (Exception e) {
                if (!arret) Log.i(TAG, "Connection lost: " + e.getMessage());
            }
            fermer();
            if (arret) return;
            if (ouverte) recul = 1000;
            if (reveille) recul = 1000;
            attendre(recul);
            recul = Math.min(recul * 2, 60_000);
        }
    }

    /** Opens the stream and reads it until it breaks. True if it had opened. */
    private boolean ecouter() throws IOException {
        HttpURLConnection h = requete("/v1/chain/stream");
        h.setRequestProperty("Accept", "text/event-stream");
        h.setRequestProperty("X-Lector-Ping", String.valueOf(PING_S));
        h.setReadTimeout((int) SILENCE_MAX);
        connexion = h;
        verifierStatut(h);
        dernierOctet = SystemClock.elapsedRealtime();
        boolean ouverte = true;
        // The stream is open first, so nothing can slip between the check and it.
        verifierManifeste();
        try (BufferedReader lecteur = new BufferedReader(new InputStreamReader(h.getInputStream(), StandardCharsets.UTF_8), 1024)) {
            String type = "message";
            String ligne;
            while (!arret && connexion == h && (ligne = lecteur.readLine()) != null) {
                dernierOctet = SystemClock.elapsedRealtime();
                if (ligne.isEmpty()) {
                    type = "message";
                } else if (ligne.startsWith("event:")) {
                    type = ligne.substring(6).trim();
                } else if (ligne.startsWith("data:") && "vault-change".equals(type)) {
                    if (!ligne.contains(Coffre.appareil(this))) changement();
                } else if (ligne.startsWith(": ping") && !manque) {
                    Rappels.aJour(this);
                }
            }
        } catch (IOException e) {
            if (!arret) Log.i(TAG, "Stream closed: " + e.getMessage());
        }
        return ouverte;
    }

    /** Did anything change while the phone was unreachable? Also sends waiting notes. */
    private void verifierManifeste() throws IOException {
        HttpURLConnection h = requete("/v1/chain/manifest");
        h.setReadTimeout(30_000);
        String connu = Coffre.prefs(this).getString("etag", null);
        if (connu != null) h.setRequestProperty("If-None-Match", connu);
        try {
            int s = h.getResponseCode();
            if (s == 304) {
                if (Coffre.prefs(this).getInt("attente", 0) > 0) changement();
                else if (!manque) Rappels.aJour(this);
                return;
            }
            verifierStatut(h);
            etagVu = h.getHeaderField("ETag");
            changement();
        } finally {
            h.disconnect();
        }
    }

    private HttpURLConnection requete(String chemin) throws IOException {
        String preuve = Coffre.preuve(this);
        String id = Coffre.chainId(this);
        if (preuve == null || id == null) throw new IOException("no proof");
        HttpURLConnection h = (HttpURLConnection) new URL(Coffre.serveur(this) + chemin).openConnection();
        h.setConnectTimeout(20_000);
        h.setUseCaches(false);
        h.setInstanceFollowRedirects(false);
        h.setRequestProperty("User-Agent", "Lector");
        h.setRequestProperty("X-Lector-Chain-Id", id);
        h.setRequestProperty("X-Lector-Chain-Proof", preuve);
        h.setRequestProperty("X-Lector-Device", Coffre.appareil(this));
        return h;
    }

    private void verifierStatut(HttpURLConnection h) throws IOException {
        int s = h.getResponseCode();
        if (s == 200) return;
        long attendre = 0;
        try {
            attendre = Math.min(Long.parseLong(h.getHeaderField("Retry-After")) * 1000, GARDE);
        } catch (NumberFormatException ignored) {
            // No header.
        }
        boolean lector = false;
        if (s == 403 || s == 404) {
            // Only the relay's own refusal counts, not a captive portal or a proxy.
            try (InputStream in = h.getErrorStream()) {
                byte[] b = new byte[512];
                int n = in == null ? 0 : in.read(b);
                lector = n > 0 && new String(b, 0, n, StandardCharsets.UTF_8).contains("\"CHAIN_");
            } catch (IOException ignored) {
                // Unreadable: try again later.
            }
        }
        throw new Refus(lector || (s != 403 && s != 404) ? s : 0, attendre);
    }

    private static final class Refus extends IOException {
        final int status;
        final long attendre;

        Refus(int status, long attendre) {
            super("HTTP " + status);
            this.status = status;
            this.attendre = attendre;
        }
    }

    private void fermer() {
        HttpURLConnection h = connexion;
        connexion = null;
        if (h != null) h.disconnect();
    }

    /** Breaks the connection from the main thread (disconnect may touch the network). */
    private void couper() {
        HttpURLConnection h = connexion;
        connexion = null;
        if (h != null) new Thread(h::disconnect, "lector-fin").start();
    }

    private void reconnecter() {
        tenir(30_000);
        couper();
        reveiller();
    }

    private void attendre(long ms) {
        synchronized (signal) {
            if (!reveille && !arret) {
                try {
                    signal.wait(ms);
                } catch (InterruptedException ignored) {
                    // Woken up.
                }
            }
            reveille = false;
        }
    }

    private void reveiller() {
        synchronized (signal) {
            reveille = connexion == null;
            signal.notifyAll();
        }
    }

    private void tenir(long ms) {
        verrou.acquire(ms);
    }

    // --- Passes (main thread) ---

    private void changement() {
        manque = true;
        tenir(60_000);
        principal.post(() -> demanderPassage(REGROUPER));
    }

    private void demanderPassage(long delai) {
        if (auPremierPlan) return; // the page on screen follows; caught up when it leaves
        principal.removeCallbacks(passage);
        principal.postDelayed(passage, delai);
    }

    private void passer() {
        tenir(5L * 60 * 1000);
        manque = false;
        String etag = etagVu;
        Fond.passer(this, code -> {
            if ("OK".equals(code)) {
                if (etag != null) Coffre.prefs(this).edit().putString("etag", etag).apply();
            } else if (!"NO_CHAIN".equals(code)) {
                // Tried again at the next reconnection or watchdog alarm.
                manque = true;
                principal.removeCallbacks(passage);
                principal.postDelayed(passage, "OFFLINE".equals(code) ? 60_000 : 120_000);
            }
            if (verrou.isHeld()) verrou.release();
        });
    }

    // --- Watchdog ---

    private static PendingIntent intentionGarde(Context c) {
        return PendingIntent.getBroadcast(c, 2, new Intent(c, ReveilReceiver.class).setAction(ReveilReceiver.GARDE),
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static void garde(Context c) {
        ReveilReceiver.poser(c.getSystemService(AlarmManager.class), AlarmManager.ELAPSED_REALTIME_WAKEUP,
            SystemClock.elapsedRealtime() + GARDE, intentionGarde(c));
    }

    private Notification notification() {
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel ch = new NotificationChannel(CANAL, "Live sync", NotificationManager.IMPORTANCE_MIN);
            ch.setDescription("Keeps your notes and reminders up to date while Lector is closed");
            ch.setShowBadge(false);
            getSystemService(NotificationManager.class).createNotificationChannel(ch);
        }
        return new NotificationCompat.Builder(this, CANAL)
            .setSmallIcon(R.drawable.ic_stat_lector)
            .setColor(ContextCompat.getColor(this, R.color.colorPrimary))
            .setContentTitle("Notes and reminders stay up to date")
            .setPriority(NotificationCompat.PRIORITY_MIN)
            .setVisibility(NotificationCompat.VISIBILITY_SECRET)
            .setShowWhen(false)
            .setOngoing(true)
            .setContentIntent(PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class), PendingIntent.FLAG_IMMUTABLE))
            .build();
    }
}
