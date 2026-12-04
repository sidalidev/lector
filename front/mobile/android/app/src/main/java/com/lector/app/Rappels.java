package com.lector.app;

import android.Manifest;
import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import java.util.Calendar;
import java.util.HashSet;
import java.util.Iterator;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Reminder engine: keeps the list read from the notes and one alarm, at the
 * next due time. Wall-clock times ("local") are kept, so a time zone change
 * moves reminders without reading the notes again. Everything is shown once:
 * shown ids are remembered.
 */
final class Rappels {

    static final String CANAL = "reminders";
    static final String EXTRA = "rappel";
    private static final long JOUR = 24L * 3600 * 1000;

    private Rappels() {}

    private static SharedPreferences prefs(Context c) {
        return c.getApplicationContext().getSharedPreferences("rappels", Context.MODE_PRIVATE);
    }

    /** The vault the list comes from ("cloud://", "content://..."), or null. */
    static String source(Context c) {
        return prefs(c).getString("source", null);
    }

    /**
     * Replaces the list. A reminder whose time has already passed is shown now
     * only if this phone could not have known it in time (it was last up to date
     * before that time); otherwise it was written after the fact.
     */
    static synchronized void programmer(Context c, String source, JSONArray liste) throws JSONException {
        long maintenant = System.currentTimeMillis();
        SharedPreferences p = prefs(c);
        boolean memeSource = source.equals(p.getString("source", null));
        long aJour = memeSource ? p.getLong("aJour", maintenant) : maintenant;
        JSONObject montres = memeSource ? lire(p) : new JSONObject();
        Set<Integer> presents = new HashSet<>();
        for (int i = 0; i < liste.length(); i++) {
            JSONObject r = liste.getJSONObject(i);
            presents.add(r.getInt("id"));
            long quand = quand(r);
            String cle = String.valueOf(r.getInt("id"));
            if (quand <= maintenant && quand <= aJour && !montres.has(cle)) {
                // Unless it is still waiting in the old list: its alarm is about to ring.
                if (!dansAncienne(p, r.getInt("id"))) montres.put(cle, quand);
            }
        }
        // Checked, deleted or moved elsewhere: its notification goes away.
        NotificationManagerCompat nm = NotificationManagerCompat.from(c);
        for (Iterator<String> it = montres.keys(); it.hasNext(); ) {
            String cle = it.next();
            int id = Integer.parseInt(cle);
            if (!presents.contains(id)) {
                nm.cancel(CANAL, id);
                if (montres.getLong(cle) < maintenant - 3 * JOUR) it.remove();
            }
        }
        p.edit()
            .putString("source", source)
            .putString("liste", liste.toString())
            .putString("montres", montres.toString())
            .putLong("aJour", maintenant)
            .commit();
        sonner(c);
    }

    /** The phone knows everything the relay has, right now. */
    static synchronized void aJour(Context c) {
        prefs(c).edit().putLong("aJour", System.currentTimeMillis()).apply();
    }

    static synchronized void oublier(Context c, String source) {
        if (!source.equals(source(c))) return;
        JSONObject montres = lire(prefs(c));
        NotificationManagerCompat nm = NotificationManagerCompat.from(c);
        for (Iterator<String> it = montres.keys(); it.hasNext(); ) nm.cancel(CANAL, Integer.parseInt(it.next()));
        prefs(c).edit().clear().commit();
        armer(c, 0);
        TachesWidget.vider(c);
    }

    /** Shows what is due and sets the alarm for the next one. */
    static synchronized void sonner(Context c) {
        SharedPreferences p = prefs(c);
        long maintenant = System.currentTimeMillis();
        long prochain = 0;
        JSONObject montres = lire(p);
        boolean change = false;
        try {
            JSONArray liste = new JSONArray(p.getString("liste", "[]"));
            boolean permis = permis(c);
            for (int i = 0; i < liste.length(); i++) {
                JSONObject r = liste.getJSONObject(i);
                String cle = String.valueOf(r.getInt("id"));
                if (montres.has(cle)) continue;
                long quand = quand(r);
                if (quand > maintenant) {
                    if (prochain == 0 || quand < prochain) prochain = quand;
                } else if (permis) {
                    montrer(c, r);
                    montres.put(cle, quand);
                    change = true;
                }
            }
        } catch (JSONException e) {
            // A broken list is replaced at the next pass.
        }
        if (change) p.edit().putString("montres", montres.toString()).commit();
        armer(c, prochain);
    }

    static boolean permis(Context c) {
        if (Build.VERSION.SDK_INT >= 33
            && ContextCompat.checkSelfPermission(c, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return false;
        return NotificationManagerCompat.from(c).areNotificationsEnabled();
    }

    private static boolean dansAncienne(SharedPreferences p, int id) {
        try {
            JSONArray l = new JSONArray(p.getString("liste", "[]"));
            for (int i = 0; i < l.length(); i++) if (l.getJSONObject(i).getInt("id") == id) return true;
        } catch (JSONException e) {
            // Unreadable: treated as unknown.
        }
        return false;
    }

    private static JSONObject lire(SharedPreferences p) {
        try {
            return new JSONObject(p.getString("montres", "{}"));
        } catch (JSONException e) {
            return new JSONObject();
        }
    }

    /** "2026-11-03T14:30" in the time zone the phone is in now. */
    static long quand(JSONObject r) throws JSONException {
        String l = r.optString("local", "");
        if (l.length() < 16) return r.getLong("quand");
        try {
            Calendar cal = Calendar.getInstance();
            cal.clear();
            cal.set(
                Integer.parseInt(l.substring(0, 4)), Integer.parseInt(l.substring(5, 7)) - 1, Integer.parseInt(l.substring(8, 10)),
                Integer.parseInt(l.substring(11, 13)), Integer.parseInt(l.substring(14, 16)), 0);
            return cal.getTimeInMillis();
        } catch (NumberFormatException e) {
            return r.getLong("quand");
        }
    }

    private static void armer(Context c, long quand) {
        AlarmManager am = c.getSystemService(AlarmManager.class);
        PendingIntent pi = PendingIntent.getBroadcast(c, 1,
            new Intent(c, ReveilReceiver.class).setAction(ReveilReceiver.RAPPEL),
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        if (quand == 0) {
            am.cancel(pi);
            return;
        }
        ReveilReceiver.poser(am, AlarmManager.RTC_WAKEUP, quand, pi);
    }

    private static void montrer(Context c, JSONObject r) throws JSONException {
        creerCanal(c);
        int id = r.getInt("id");
        Intent ouvrir = new Intent(c, MainActivity.class)
            .setAction(Intent.ACTION_VIEW)
            .putExtra(EXTRA, r.toString())
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        Notification n = new NotificationCompat.Builder(c, CANAL)
            .setSmallIcon(R.drawable.ic_stat_lector)
            .setColor(ContextCompat.getColor(c, R.color.colorPrimary))
            .setContentTitle(r.optString("titre"))
            .setContentText(r.optString("note"))
            .setStyle(new NotificationCompat.BigTextStyle().bigText(r.optString("note")))
            .setCategory(NotificationCompat.CATEGORY_REMINDER)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setDefaults(NotificationCompat.DEFAULT_ALL)
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
            .setWhen(quand(r))
            .setShowWhen(true)
            .setAutoCancel(true)
            .setContentIntent(PendingIntent.getActivity(c, id, ouvrir, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE))
            .build();
        NotificationManagerCompat.from(c).notify(CANAL, id, n);
    }

    private static void creerCanal(Context c) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationChannel ch = new NotificationChannel(CANAL, "Reminders", NotificationManager.IMPORTANCE_HIGH);
        ch.setDescription("Tasks you gave a date or a time");
        ch.setLockscreenVisibility(Notification.VISIBILITY_PRIVATE);
        ch.enableVibration(true);
        c.getSystemService(NotificationManager.class).createNotificationChannel(ch);
    }
}
