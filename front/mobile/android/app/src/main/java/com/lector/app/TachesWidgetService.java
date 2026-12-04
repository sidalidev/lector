package com.lector.app;

import android.content.Context;
import android.content.Intent;
import android.widget.RemoteViews;
import android.widget.RemoteViewsService;
import androidx.core.content.ContextCompat;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.List;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

/** Rows of the Tasks widget: section titles and tasks, sorted by the app. */
public class TachesWidgetService extends RemoteViewsService {

    @Override
    public RemoteViewsFactory onGetViewFactory(Intent intent) {
        return new Lignes(getApplicationContext());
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
        private final List<Ligne> lignes = new ArrayList<>();

        Lignes(Context c) {
            this.c = c;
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
            Calendar cal = Calendar.getInstance();
            String aujourdhui = jour(cal);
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
            v.setTextViewText(R.id.widget_tache_titre, t.optString("titre"));
            List<String> detail = new ArrayList<>();
            String j = t.optString("jour", "");
            String heure = t.isNull("heure") ? "" : t.optString("heure", "");
            boolean duJour = c.getString(R.string.widget_aujourdhui).equals(sectionDe(position));
            if (!duJour) detail.add(date(j));
            if (!heure.isEmpty()) detail.add(heure);
            String note = t.optString("note", "");
            if (!note.isEmpty()) detail.add(note);
            v.setTextViewText(R.id.widget_tache_detail, String.join(" · ", detail));
            v.setTextColor(R.id.widget_tache_detail, ContextCompat.getColor(c, l.retard ? R.color.widget_accent : R.color.widget_doux));

            JSONObject ouvrir = new JSONObject();
            try {
                ouvrir.put("chemin", t.optString("chemin"));
                ouvrir.put("ligne", t.optInt("ligne", 1));
                ouvrir.put("brut", t.optString("brut"));
            } catch (Exception ignored) {
                // Opens the app only.
            }
            v.setOnClickFillInIntent(R.id.widget_tache, new Intent().putExtra(Rappels.EXTRA, ouvrir.toString()));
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
            String cle = l.tache == null ? "s:" + l.section : l.tache.optString("chemin") + "\n" + l.tache.optString("brut");
            return cle.hashCode();
        }

        @Override
        public boolean hasStableIds() {
            return true;
        }
    }
}
