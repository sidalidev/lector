package com.lector.app;

import android.appwidget.AppWidgetManager;
import android.content.Context;
import android.content.Intent;
import android.graphics.Paint;
import android.view.View;
import android.widget.RemoteViews;
import android.widget.RemoteViewsService;
import androidx.core.content.ContextCompat;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONObject;

/** Rows of a Tasks widget: the reminders under their section titles, or the open tasks of the chosen list. */
public class TachesWidgetService extends RemoteViewsService {

    @Override
    public RemoteViewsFactory onGetViewFactory(Intent intent) {
        return new Lignes(getApplicationContext(), intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID));
    }

    private static final class Ligne {
        final String section;
        final JSONObject tache;
        final boolean retard;

        Ligne(String section, JSONObject tache, boolean retard) {
            this.section = section;
            this.tache = tache;
            this.retard = retard;
        }
    }

    static final class Lignes implements RemoteViewsFactory {
        private final Context c;
        private final int id;
        private final List<Ligne> lignes = new ArrayList<>();
        /** Ticked on the widget, not written in the note yet. */
        private Set<String> cochees = new HashSet<>();
        private String aujourdhui = "";
        /** This widget shows one list, not the reminders. */
        private boolean uneListe;

        Lignes(Context c, int id) {
            this.c = c;
            this.id = id;
        }

        private static String jour(Calendar cal) {
            return String.format(Locale.ROOT, "%04d-%02d-%02d",
                cal.get(Calendar.YEAR), cal.get(Calendar.MONTH) + 1, cal.get(Calendar.DAY_OF_MONTH));
        }

        @Override
        public void onCreate() {}

        @Override
        public void onDataSetChanged() {
            lignes.clear();
            cochees = TachesWidget.cochees(c);
            Calendar cal = Calendar.getInstance();
            aujourdhui = jour(cal);
            String cle = TachesWidget.groupe(c, id);
            uneListe = cle != null;
            if (uneListe) {
                // The open tasks of the list, in the order of its note.
                JSONObject g = TachesWidget.trouver(c, cle);
                JSONArray t = g == null ? null : g.optJSONArray("taches");
                for (int i = 0; t != null && i < t.length(); i++) {
                    JSONObject o = t.optJSONObject(i);
                    if (o == null) continue;
                    String j = o.isNull("jour") ? "" : o.optString("jour", "");
                    lignes.add(new Ligne(null, o, !j.isEmpty() && j.compareTo(aujourdhui) < 0));
                }
                return;
            }
            cal.add(Calendar.DAY_OF_YEAR, 7);
            String limite = jour(cal);
            List<JSONObject> retard = new ArrayList<>(), jour = new ArrayList<>(), suite = new ArrayList<>();
            JSONArray l = TachesWidget.liste(c);
            for (int i = 0; i < l.length(); i++) {
                JSONObject t = l.optJSONObject(i);
                if (t == null) continue;
                String j = t.optString("jour", "");
                if (j.isEmpty()) continue;
                int a = j.compareTo(aujourdhui);
                if (a < 0) retard.add(t);
                else if (a == 0) jour.add(t);
                else if (j.compareTo(limite) <= 0) suite.add(t);
            }
            ajouter(c.getString(R.string.widget_retard), retard, true);
            ajouter(c.getString(R.string.widget_aujourdhui), jour, false);
            ajouter(c.getString(R.string.widget_suite), suite, false);
        }

        private void ajouter(String titre, List<JSONObject> taches, boolean retard) {
            if (taches.isEmpty()) return;
            lignes.add(new Ligne(titre, null, retard));
            for (JSONObject t : taches) lignes.add(new Ligne(null, t, retard));
        }

        @Override
        public void onDestroy() {
            lignes.clear();
        }

        @Override
        public int getCount() {
            return lignes.size();
        }

        /** "Tue 8 Dec" for a day that is not today. */
        private static String date(String j) {
            try {
                Calendar cal = Calendar.getInstance();
                cal.clear();
                cal.set(Integer.parseInt(j.substring(0, 4)), Integer.parseInt(j.substring(5, 7)) - 1, Integer.parseInt(j.substring(8, 10)));
                return new SimpleDateFormat("EEE d MMM", Locale.ENGLISH).format(cal.getTime());
            } catch (RuntimeException e) {
                return j;
            }
        }

        @Override
        public RemoteViews getViewAt(int position) {
            if (position >= lignes.size()) return null;
            Ligne l = lignes.get(position);
            if (l.tache == null) {
                RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_section);
                v.setTextViewText(R.id.widget_section, l.section);
                v.setTextColor(R.id.widget_section, ContextCompat.getColor(c, l.retard ? R.color.widget_accent : R.color.widget_doux));
                return v;
            }
            JSONObject t = l.tache;
            RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_tache);
            String titre = t.optString("titre");
            boolean cochee = cochees.contains(TachesWidget.cle(t));
            v.setTextViewText(R.id.widget_tache_titre, titre);
            v.setTextColor(R.id.widget_tache_titre, ContextCompat.getColor(c, cochee ? R.color.widget_doux : R.color.widget_texte));
            v.setInt(R.id.widget_tache_titre, "setPaintFlags",
                Paint.ANTI_ALIAS_FLAG | Paint.SUBPIXEL_TEXT_FLAG | (cochee ? Paint.STRIKE_THRU_TEXT_FLAG : 0));
            v.setImageViewResource(R.id.widget_tache_case, cochee ? R.drawable.widget_case_cochee : R.drawable.widget_case);
            v.setContentDescription(R.id.widget_tache_case, c.getString(cochee ? R.string.widget_decocher : R.string.widget_cocher) + ": " + titre);
            List<String> detail = new ArrayList<>();
            String j = t.isNull("jour") ? "" : t.optString("jour", "");
            String heure = t.isNull("heure") ? "" : t.optString("heure", "");
            if (uneListe) {
                // In a list, only a dated task says when; its note is the list itself.
                if (j.equals(aujourdhui)) detail.add(c.getString(R.string.widget_aujourdhui));
                else if (!j.isEmpty()) detail.add(date(j));
            } else if (!c.getString(R.string.widget_aujourdhui).equals(sectionDe(position))) {
                detail.add(date(j));
            }
            if (!heure.isEmpty()) detail.add(heure);
            String note = uneListe ? "" : t.optString("note", "");
            if (!note.isEmpty()) detail.add(note);
            v.setTextViewText(R.id.widget_tache_detail, String.join(" · ", detail));
            v.setViewVisibility(R.id.widget_tache_detail, detail.isEmpty() ? View.GONE : View.VISIBLE);
            v.setTextColor(R.id.widget_tache_detail, ContextCompat.getColor(c, l.retard ? R.color.widget_accent : R.color.widget_doux));

            JSONObject tache = new JSONObject();
            try {
                tache.put("chemin", t.optString("chemin"));
                tache.put("ligne", t.optInt("ligne", 1));
                tache.put("brut", t.optString("brut"));
            } catch (Exception ignored) {
                // Opens the app only.
            }
            v.setOnClickFillInIntent(R.id.widget_tache_case, new Intent()
                .putExtra(TachesWidget.ACTION, "cocher")
                .putExtra(TachesWidget.TACHE, tache.toString()));
            v.setOnClickFillInIntent(R.id.widget_tache, new Intent().putExtra(Rappels.EXTRA, tache.toString()));
            return v;
        }

        private String sectionDe(int position) {
            for (int i = position; i >= 0; i--) if (lignes.get(i).tache == null) return lignes.get(i).section;
            return "";
        }

        @Override
        public RemoteViews getLoadingView() {
            return null;
        }

        @Override
        public int getViewTypeCount() {
            return 2;
        }

        @Override
        public long getItemId(int position) {
            Ligne l = lignes.get(position);
            String cle = l.tache == null ? "s:" + l.section
                : l.tache.optString("chemin") + "\n" + l.tache.optInt("ligne") + "\n" + l.tache.optString("brut");
            return cle.hashCode();
        }

        @Override
        public boolean hasStableIds() {
            return true;
        }
    }
}
