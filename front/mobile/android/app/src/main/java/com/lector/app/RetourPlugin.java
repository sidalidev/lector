package com.lector.app;

import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * The back gesture inside the app: what is open on top (a sheet, a note, a
 * folder) closes first, one per gesture. With nothing left to close, the
 * system takes it, with its own preview of the home screen.
 */
@CapacitorPlugin(name = "Retour")
public class RetourPlugin extends Plugin {

    private OnBackPressedCallback retour;

    @Override
    public void load() {
        retour = new OnBackPressedCallback(false) {
            @Override
            public void handleOnBackPressed() {
                notifyListeners("retour", new JSObject());
            }
        };
        getActivity().getOnBackPressedDispatcher().addCallback(getActivity(), retour);
    }

    /** How many screens are open on top of the first one. */
    @PluginMethod
    public void profondeur(PluginCall call) {
        boolean actif = call.getInt("n", 0) > 0;
        getActivity().runOnUiThread(() -> retour.setEnabled(actif));
        call.resolve();
    }
}
