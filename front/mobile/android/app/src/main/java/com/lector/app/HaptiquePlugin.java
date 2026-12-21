package com.lector.app;

import android.content.Context;
import android.media.AudioManager;
import android.os.Build;
import android.view.HapticFeedbackConstants;
import android.view.View;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Haptic feedback through the view, so the system "Touch feedback" setting is
 * respected and no VIBRATE permission is needed. Also tells whether the phone
 * is in ringer mode, so interface sounds stay quiet on vibrate or silent.
 */
@CapacitorPlugin(name = "Haptique")
public class HaptiquePlugin extends Plugin {

    /** Sounds play only in ringer mode: never on vibrate or silent. */
    @PluginMethod
    public void sonnerie(PluginCall call) {
        AudioManager audio = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
        JSObject r = new JSObject();
        r.put("active", audio != null && audio.getRingerMode() == AudioManager.RINGER_MODE_NORMAL);
        call.resolve(r);
    }

    @PluginMethod
    public void jouer(PluginCall call) {
        String type = call.getString("type", "confirm");
        getActivity().runOnUiThread(() -> {
            View vue = getBridge().getWebView();
            int effet;
            if ("tick".equals(type)) {
                effet = HapticFeedbackConstants.CLOCK_TICK;
            } else if ("seuil".equals(type)) {
                // A gesture passes the point where it will act.
                effet = Build.VERSION.SDK_INT >= 34
                    ? HapticFeedbackConstants.GESTURE_THRESHOLD_ACTIVATE
                    : HapticFeedbackConstants.CLOCK_TICK;
            } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                effet = HapticFeedbackConstants.CONFIRM;
            } else {
                effet = HapticFeedbackConstants.CONTEXT_CLICK;
            }
            if (vue != null) vue.performHapticFeedback(effet);
            call.resolve();
        });
    }
}
