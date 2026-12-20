package com.lector.app;

import android.Manifest;
import android.content.Intent;
import android.os.Build;
import android.os.SystemClock;
import android.view.View;
import android.view.inputmethod.InputMethodManager;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Reminders of the app: hands the list to the engine, says which one was tapped. */
@CapacitorPlugin(name = "Rappels", permissions = @Permission(alias = "display", strings = { Manifest.permission.POST_NOTIFICATIONS }))
public class RappelsPlugin extends Plugin {

    /** When a reminder or the Tasks widget was last tapped (elapsedRealtime). */
    private volatile long touche = -60_000;

    @Override
    public void load() {
        ouvrir(getActivity().getIntent());
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        ouvrir(intent);
    }

    private void ouvrir(Intent intent) {
        String w = intent == null ? null : intent.getStringExtra(TachesWidget.ACTION);
        if (w != null && (intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) == 0) {
            // "liste" and "carte": the note of the list the widget shows, to add to it or see it.
            String chemin = intent.getStringExtra(TachesWidget.CHEMIN);
            intent.removeExtra(TachesWidget.ACTION);
            intent.removeExtra(TachesWidget.CHEMIN);
            JSObject o = new JSObject().put("action", w);
            if (chemin != null) o.put("chemin", chemin);
            // Launched from the widget: the app shows what it asked for, not the last note.
            touche = SystemClock.elapsedRealtime();
            notifyListeners("widget", o, true);
            return;
        }
        String r = intent == null ? null : intent.getStringExtra(Rappels.EXTRA);
        if (r == null || (intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return;
        intent.removeExtra(Rappels.EXTRA);
        touche = SystemClock.elapsedRealtime();
        try {
            notifyListeners("ouvert", JSObject.fromJSONObject(new JSONObject(r)), true);
        } catch (JSONException ignored) {
            // Nothing to open.
        }
    }

    /** Was the app opened by tapping a reminder or the widget? Asked once, at startup. */
    @PluginMethod
    public void lancement(PluginCall call) {
        call.resolve(new JSObject().put("rappel", SystemClock.elapsedRealtime() - touche < 15_000));
    }

    @PluginMethod
    public void programmer(PluginCall call) {
        try {
            Rappels.programmer(getContext(), call.getString("source", ""), new JSONArray(call.getString("rappels", "[]")));
            String w = call.getString("widget");
            if (w != null) TachesWidget.enregistrer(getContext(), new JSONArray(w));
            String g = call.getString("listes");
            if (g != null) TachesWidget.enregistrerGroupes(getContext(), new JSONArray(g));
            call.resolve();
        } catch (JSONException e) {
            call.reject("Invalid reminders");
        }
    }

    /**
     * Shows the keyboard for the field the page just focused: opened from the
     * widget, a focus without a touch does not bring it up by itself.
     */
    @PluginMethod
    public void clavier(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            View vue = getBridge().getWebView();
            vue.requestFocus();
            InputMethodManager imm = getContext().getSystemService(InputMethodManager.class);
            if (imm != null) imm.showSoftInput(vue, 0);
        });
        call.resolve();
    }

    /** Ticks made on the widget that no background pass has written yet. */
    @PluginMethod
    public void coches(PluginCall call) {
        call.resolve(new JSObject().put("coches", TachesWidget.coches(getContext()).toString()));
    }

    /** Ticks the app wrote in their notes (or found nothing left to tick). */
    @PluginMethod
    public void cochesEcrites(PluginCall call) {
        try {
            TachesWidget.cochesEcrites(getContext(), new JSONArray(call.getString("coches", "[]")));
            call.resolve();
        } catch (JSONException e) {
            call.reject("Invalid ticks");
        }
    }

    @Override
    @PluginMethod
    public void checkPermissions(PluginCall call) {
        call.resolve(etat());
    }

    @Override
    @PluginMethod
    public void requestPermissions(PluginCall call) {
        if (Build.VERSION.SDK_INT < 33 || getPermissionState("display") == PermissionState.GRANTED) {
            call.resolve(etat());
            return;
        }
        requestPermissionForAlias("display", call, "surPermission");
    }

    @PermissionCallback
    private void surPermission(PluginCall call) {
        if (Rappels.permis(getContext())) Rappels.sonner(getContext());
        call.resolve(etat());
    }

    private JSObject etat() {
        String e;
        if (Rappels.permis(getContext())) e = "granted";
        else if (Build.VERSION.SDK_INT < 33) e = "denied";
        else {
            PermissionState s = getPermissionState("display");
            // Allowed once, then turned off in the system settings.
            e = s == PermissionState.GRANTED ? "denied" : s.toString();
        }
        return new JSObject().put("display", e);
    }
}
