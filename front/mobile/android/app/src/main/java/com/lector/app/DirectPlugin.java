package com.lector.app;

import android.content.pm.ApplicationInfo;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Live sync with the app closed: starts with the chain, stops with it. */
@CapacitorPlugin(name = "Direct")
public class DirectPlugin extends Plugin {

    @PluginMethod
    public void activer(PluginCall call) {
        String chainId = call.getString("chainId");
        String preuve = call.getString("preuve");
        String serveur = call.getString("serveur");
        if (chainId == null || preuve == null || serveur == null || !(serveur.startsWith("https://") || essai(serveur))) {
            call.reject("Incomplete chain");
            return;
        }
        try {
            boolean nouveau = Coffre.garder(getContext(), chainId, preuve, serveur);
            SyncService.demarrer(getContext(), nouveau ? SyncService.RECONNECTER : null);
            FilSync.programmer(getContext());
            call.resolve();
        } catch (Exception e) {
            call.reject("Keystore unavailable", e);
        }
    }

    /** A test relay on this device, in a debug build only. */
    private boolean essai(String serveur) {
        return (getContext().getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0 && serveur.startsWith("http://localhost:");
    }

    @PluginMethod
    public void arreter(PluginCall call) {
        SyncService.oublier(getContext());
        call.resolve();
    }

    @PluginMethod
    public void enAttente(PluginCall call) {
        Coffre.prefs(getContext()).edit().putInt("attente", call.getInt("n", 0)).apply();
        call.resolve();
    }

    @Override
    protected void handleOnResume() {
        SyncService.auPremierPlan = true;
        if (Coffre.actif(getContext())) SyncService.demarrer(getContext(), null);
    }

    @Override
    protected void handleOnPause() {
        SyncService.auPremierPlan = false;
        SyncService.quittePremierPlan(getContext());
    }
}
