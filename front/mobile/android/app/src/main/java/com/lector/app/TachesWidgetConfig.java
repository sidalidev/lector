package com.lector.app;

import android.appwidget.AppWidgetManager;
import android.content.Intent;
import android.os.Bundle;
import android.view.View;
import android.widget.ArrayAdapter;
import android.widget.ListView;
import androidx.appcompat.app.AppCompatActivity;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * What a Tasks widget shows: the reminders, the Inbox or one list. The
 * launcher opens this screen when the widget is added, and again from the
 * widget's edit button. The lists are the ones the app last read in the notes.
 */
public class TachesWidgetConfig extends AppCompatActivity {

    @Override
    protected void onCreate(Bundle etat) {
        super.onCreate(etat);
        // Leaving without a choice: the launcher does not add the widget.
        setResult(RESULT_CANCELED);
        int id = getIntent().getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID);
        if (id == AppWidgetManager.INVALID_APPWIDGET_ID) {
            finish();
            return;
        }
        setContentView(R.layout.widget_config);

        List<String> cles = new ArrayList<>();
        List<String> noms = new ArrayList<>();
        cles.add(null);
        noms.add(getString(R.string.widget_rappels));
        JSONArray g = TachesWidget.groupes(this);
        for (int i = 0; i < g.length(); i++) {
            JSONObject o = g.optJSONObject(i);
            if (o == null) continue;
            String cle = o.optString("cle", "");
            String nom = o.optString("nom", "");
            if (cle.isEmpty() || nom.isEmpty()) continue;
            cles.add(cle);
            noms.add(nom);
        }
        // The list this widget shows stays in the choices once it is finished.
        String actuelle = TachesWidget.groupe(this, id);
        if (actuelle != null && !cles.contains(actuelle) && !TachesWidget.nom(this, id).isEmpty()) {
            cles.add(actuelle);
            noms.add(TachesWidget.nom(this, id));
        }
        findViewById(R.id.config_aide).setVisibility(cles.size() > 1 ? View.GONE : View.VISIBLE);

        ListView liste = findViewById(R.id.config_liste);
        liste.setAdapter(new ArrayAdapter<>(this, R.layout.widget_config_ligne, noms));
        liste.setChoiceMode(ListView.CHOICE_MODE_SINGLE);
        liste.setItemChecked(Math.max(0, cles.indexOf(actuelle)), true);
        liste.setOnItemClickListener((parent, vue, position, ligne) -> {
            TachesWidget.choisir(this, id, cles.get(position), noms.get(position));
            setResult(RESULT_OK, new Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id));
            finish();
        });
    }
}
