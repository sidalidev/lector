package com.lector.app;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.widget.RemoteViews;
import java.util.Calendar;
import java.util.HashSet;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Tasks widget. Each widget shows what its owner chose (TachesWidgetConfig):
 * the reminders (overdue, today and the next 7 days), the Inbox, or one list
 * of the Tasks page. Everything comes from what the app (or the background
 * pass) last read in the notes: nothing is read from the network or the notes
 * here. Redrawn when the data changes and after midnight.
 */
public class TachesWidget extends AppWidgetProvider {

    static final String ACTION = "lector.widget";
    /** With the actions "liste" and "carte": the note of the list the widget shows. */
    static final String CHEMIN = "lector.widget.chemin";
    /** A tap inside the list of tasks: tick a task, or open its note. */
    static final String CLIC = "com.lector.app.WIDGET_CLIC";
    /** With the action "cocher": { chemin, ligne, brut } of the task. */
    static final String TACHE = "lector.widget.tache";

    private static SharedPreferences prefs(Context c) {
        return c.getApplicationContext().getSharedPreferences("widget", Context.MODE_PRIVATE);
    }

    static JSONArray liste(Context c) {
        try {
            return new JSONArray(prefs(c).getString("liste", "[]"));
        } catch (Exception e) {
            return new JSONArray();
        }
    }

    /** New list from the notes; redraws only if it changed. */
    static void enregistrer(Context c, JSONArray liste) {
        String s = liste == null ? "[]" : liste.toString();
        SharedPreferences p = prefs(c);
        if (s.equals(p.getString("liste", null))) return;
        p.edit().putString("liste", s).commit();
        rafraichir(c);
    }

    // --- Ticks made on the widget ---
    // Shown at once; written in the note by the next background pass, or by
    // the app when it opens first (offline, or no live sync).

    /** Ticks waiting to be written: [{ chemin, ligne, brut, le }]. */
    static JSONArray coches(Context c) {
        try {
            return new JSONArray(prefs(c).getString("coches", "[]"));
        } catch (Exception e) {
            return new JSONArray();
        }
    }

    /** A task, whatever line it moved to. */
    static String cle(JSONObject t) {
        return t.optString("chemin") + "\n" + t.optString("brut");
    }

    static Set<String> cochees(Context c) {
        Set<String> s = new HashSet<>();
        JSONArray l = coches(c);
        for (int i = 0; i < l.length(); i++) {
            JSONObject o = l.optJSONObject(i);
            if (o != null) s.add(cle(o));
        }
        return s;
    }

    /** Ticks a task, or takes back a tick that is not written yet. True if it is now ticked. */
    static synchronized boolean basculer(Context c, JSONObject t) {
        JSONArray l = coches(c);
        JSONArray garde = new JSONArray();
        String k = cle(t);
        boolean reprise = false;
        // A tick nothing could write in a month (its vault no longer opened here) is let go.
        long vieux = System.currentTimeMillis() - 30L * 24 * 60 * 60 * 1000;
        for (int i = 0; i < l.length(); i++) {
            JSONObject o = l.optJSONObject(i);
            if (o == null || o.optLong("le", 0) < vieux) continue;
            if (k.equals(cle(o))) reprise = true;
            else garde.put(o);
        }
        if (!reprise) {
            try {
                garde.put(new JSONObject()
                    .put("chemin", t.optString("chemin"))
                    .put("ligne", t.optInt("ligne", 1))
                    .put("brut", t.optString("brut"))
                    .put("le", System.currentTimeMillis()));
            } catch (Exception ignored) {
                // Not a task: nothing to tick.
            }
        }
        prefs(c).edit().putString("coches", garde.toString()).commit();
        AppWidgetManager am = AppWidgetManager.getInstance(c);
        am.notifyAppWidgetViewDataChanged(am.getAppWidgetIds(new ComponentName(c, TachesWidget.class)), R.id.widget_liste);
        return !reprise;
    }

    /** Ticks written in their note, or with nothing left to tick there: they leave the queue. */
    static synchronized void cochesEcrites(Context c, JSONArray faites) {
        if (faites == null || faites.length() == 0) return;
        Set<String> k = new HashSet<>();
        for (int i = 0; i < faites.length(); i++) {
            JSONObject o = faites.optJSONObject(i);
            if (o != null) k.add(cle(o));
        }
        JSONArray l = coches(c);
        JSONArray garde = new JSONArray();
        for (int i = 0; i < l.length(); i++) {
            JSONObject o = l.optJSONObject(i);
            if (o != null && !k.contains(cle(o))) garde.put(o);
        }
        if (garde.length() == l.length()) return;
        prefs(c).edit().putString("coches", garde.toString()).commit();
        rafraichir(c);
    }

    /** The vault is left: its tasks, its lists and what each widget showed go with it. */
    static void vider(Context c) {
        prefs(c).edit().clear().commit();
        rafraichir(c);
    }

    /** Lists a widget can show: [{ cle, nom, taches }], the Inbox first. */
    static JSONArray groupes(Context c) {
        try {
            return new JSONArray(prefs(c).getString("groupes", "[]"));
        } catch (Exception e) {
            return new JSONArray();
        }
    }

    /** New lists from the notes; redraws only if they changed. */
    static void enregistrerGroupes(Context c, JSONArray groupes) {
        String s = groupes == null ? "[]" : groupes.toString();
        SharedPreferences p = prefs(c);
        if (s.equals(p.getString("groupes", null))) return;
        p.edit().putString("groupes", s).commit();
        rafraichir(c);
    }

    /** Key of the list this widget shows, or null for the reminders. */
    static String groupe(Context c, int id) {
        String g = prefs(c).getString("groupe_" + id, "");
        return g.isEmpty() ? null : g;
    }

    /** The list with this key in the last data; null once it is finished, renamed or deleted. */
    static JSONObject trouver(Context c, String cle) {
        JSONArray g = groupes(c);
        for (int i = 0; i < g.length(); i++) {
            JSONObject o = g.optJSONObject(i);
            if (o != null && cle.equals(o.optString("cle"))) return o;
        }
        return null;
    }

    /** Name of the list this widget shows, kept for the day the list leaves the data. */
    static String nom(Context c, int id) {
        return prefs(c).getString("nom_" + id, "");
    }

    /** The owner's choice for this widget: a list (its key and name), or the reminders (null). */
    static void choisir(Context c, int id, String cle, String nom) {
        prefs(c).edit()
            .putString("groupe_" + id, cle == null ? "" : cle)
            .putString("nom_" + id, cle == null || nom == null ? "" : nom)
            .commit();
        AppWidgetManager am = AppWidgetManager.getInstance(c);
        am.updateAppWidget(id, vue(c, id));
        am.notifyAppWidgetViewDataChanged(id, R.id.widget_liste);
    }

    /** Redraws every Tasks widget on the home screen. */
    static void rafraichir(Context c) {
        AppWidgetManager am = AppWidgetManager.getInstance(c);
        int[] ids = am.getAppWidgetIds(new ComponentName(c, TachesWidget.class));
        if (ids.length == 0) return;
        for (int id : ids) am.updateAppWidget(id, vue(c, id));
        am.notifyAppWidgetViewDataChanged(ids, R.id.widget_liste);
        minuit(c);
    }

    @Override
    public void onUpdate(Context c, AppWidgetManager am, int[] ids) {
        for (int id : ids) am.updateAppWidget(id, vue(c, id));
        am.notifyAppWidgetViewDataChanged(ids, R.id.widget_liste);
        minuit(c);
    }

    @Override
    public void onReceive(Context c, Intent i) {
        if (!CLIC.equals(i.getAction())) {
            super.onReceive(c, i);
            return;
        }
        if ("cocher".equals(i.getStringExtra(ACTION))) {
            try {
                basculer(c, new JSONObject(i.getStringExtra(TACHE)));
                SyncService.ecrireCoches(c);
            } catch (Exception ignored) {
                // Not a task: nothing to tick.
            }
            return;
        }
        // The note at the task's line.
        Intent ouvrir = new Intent(c, MainActivity.class)
            .setAction(Intent.ACTION_VIEW)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        String r = i.getStringExtra(Rappels.EXTRA);
        if (r != null) ouvrir.putExtra(Rappels.EXTRA, r);
        c.startActivity(ouvrir);
    }

    @Override
    public void onDeleted(Context c, int[] ids) {
        SharedPreferences.Editor e = prefs(c).edit();
        for (int id : ids) e.remove("groupe_" + id).remove("nom_" + id);
        e.apply();
    }

    @Override
    public void onDisabled(Context c) {
        AlarmManager am = c.getSystemService(AlarmManager.class);
        am.cancel(reveil(c));
    }

    private static RemoteViews vue(Context c, int id) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_taches);

        // One adapter per widget: the data Uri keeps the intents apart.
        Intent service = new Intent(c, TachesWidgetService.class)
            .putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id);
        service.setData(Uri.parse(service.toUri(Intent.URI_INTENT_SCHEME)));
        v.setRemoteAdapter(R.id.widget_liste, service);
        v.setEmptyView(R.id.widget_liste, R.id.widget_vide);

        // A list: its name as the title, and "+" adds to that list.
        String cle = groupe(c, id);
        String titre = c.getString(R.string.widget_nom);
        if (cle != null) {
            JSONObject g = trouver(c, cle);
            String n = g != null ? g.optString("nom", "") : nom(c, id);
            if (!n.isEmpty()) titre = n;
            if (g != null && !n.isEmpty() && !n.equals(nom(c, id))) prefs(c).edit().putString("nom_" + id, n).apply();
        }
        v.setTextViewText(R.id.widget_titre, titre);
        v.setTextViewText(R.id.widget_vide, c.getString(cle == null ? R.string.widget_vide : R.string.widget_liste_vide));
        v.setContentDescription(R.id.widget_ajouter, c.getString(cle == null ? R.string.widget_ajouter : R.string.widget_ajouter_liste));

        // The title and the empty text: the Tasks page, on this list's card for a list.
        PendingIntent page = cle == null ? action(c, "taches", null, 3) : action(c, "carte", cle, 2000 + id);
        v.setOnClickPendingIntent(R.id.widget_titre, page);
        v.setOnClickPendingIntent(R.id.widget_vide, page);
        v.setOnClickPendingIntent(R.id.widget_ajouter, cle == null ? action(c, "nouvelle", null, 4) : action(c, "liste", cle, 1000 + id));

        // Rows fill in { action "cocher", tache } on the ring, { chemin, ligne, brut }
        // elsewhere: received here, so a tick never opens the app.
        Intent clic = new Intent(c, TachesWidget.class).setAction(CLIC);
        int mutable = Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0;
        v.setPendingIntentTemplate(R.id.widget_liste,
            PendingIntent.getBroadcast(c, 2, clic, PendingIntent.FLAG_UPDATE_CURRENT | mutable));
        return v;
    }

    /** Extras do not tell two PendingIntents apart: each list widget has its own code. */
    private static PendingIntent action(Context c, String quoi, String chemin, int code) {
        Intent i = new Intent(c, MainActivity.class)
            .setAction(Intent.ACTION_VIEW)
            .putExtra(ACTION, quoi)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        if (chemin != null) i.putExtra(CHEMIN, chemin);
        return PendingIntent.getActivity(c, code, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static PendingIntent reveil(Context c) {
        Intent i = new Intent(c, TachesWidget.class).setAction(AppWidgetManager.ACTION_APPWIDGET_UPDATE);
        int[] ids = AppWidgetManager.getInstance(c).getAppWidgetIds(new ComponentName(c, TachesWidget.class));
        i.putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ids);
        return PendingIntent.getBroadcast(c, 5, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** "Today" moves at midnight: one inexact alarm, never waking the phone. */
    private static void minuit(Context c) {
        Calendar cal = Calendar.getInstance();
        cal.add(Calendar.DAY_OF_YEAR, 1);
        cal.set(Calendar.HOUR_OF_DAY, 0);
        cal.set(Calendar.MINUTE, 1);
        cal.set(Calendar.SECOND, 0);
        cal.set(Calendar.MILLISECOND, 0);
        c.getSystemService(AlarmManager.class).set(AlarmManager.RTC, cal.getTimeInMillis(), reveil(c));
    }
}
