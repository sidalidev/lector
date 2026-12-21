package com.lector.app;

import android.content.res.Configuration;
import android.os.Bundle;
import androidx.core.content.ContextCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(FilePickerPlugin.class);
        registerPlugin(AppUpdatePlugin.class);
        registerPlugin(CredentialsPlugin.class);
        registerPlugin(HaptiquePlugin.class);
        registerPlugin(RappelsPlugin.class);
        registerPlugin(DirectPlugin.class);
        registerPlugin(RetourPlugin.class);
        super.onCreate(savedInstanceState);
        // The config sets one background for both modes: use the theme one
        // (values / values-night) so dark mode never flashes cream at launch.
        if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().setBackgroundColor(ContextCompat.getColor(this, R.color.lector_fond));
        }
    }

    /** Dark mode switched while the app is open: the page follows by itself, the system bars need a word. */
    @Override
    public void onConfigurationChanged(Configuration config) {
        super.onConfigurationChanged(config);
        boolean nuit = (config.uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
        WindowInsetsControllerCompat barres = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        barres.setAppearanceLightStatusBars(!nuit);
        barres.setAppearanceLightNavigationBars(!nuit);
        if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().setBackgroundColor(ContextCompat.getColor(this, R.color.lector_fond));
        }
    }
}
