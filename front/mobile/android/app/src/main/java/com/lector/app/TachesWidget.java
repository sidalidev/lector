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
import org.json.JSONArray;

/**
 * Tasks widget: overdue, today and the next 7 days, from the list the app (or
 * the background pass) last read in the notes. Nothing is read from the
 * network or the notes here. Redrawn when the list changes and after midnight.
 */
public class TachesWidget extends AppWidgetProvider {

    static final String ACTION = "lector.widget";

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

    static void vider(Context c) {
        enregistrer(c, new JSONArray());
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

        v.setOnClickPendingIntent(R.id.widget_titre, action(c, "taches", 3));
        v.setOnClickPendingIntent(R.id.widget_ajouter, action(c, "nouvelle", 4));
        v.setOnClickPendingIntent(R.id.widget_vide, action(c, "taches", 3));

        // A row adds { chemin, ligne, brut }: the app opens the note at that line.
        Intent ouvrir = new Intent(c, MainActivity.class)
            .setAction(Intent.ACTION_VIEW)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        int mutable = Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0;
        v.setPendingIntentTemplate(R.id.widget_liste,
            PendingIntent.getActivity(c, 2, ouvrir, PendingIntent.FLAG_UPDATE_CURRENT | mutable));
        return v;
    }

    private static PendingIntent action(Context c, String quoi, int code) {
        Intent i = new Intent(c, MainActivity.class)
            .setAction(Intent.ACTION_VIEW)
            .putExtra(ACTION, quoi)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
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
