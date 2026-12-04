package com.lector.app;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

/** Alarms, start of the phone, update of the app, clock and time zone changes. */
public class ReveilReceiver extends BroadcastReceiver {

    static final String RAPPEL = "com.lector.app.RAPPEL";
    static final String GARDE = "com.lector.app.GARDE";

    @Override
    public void onReceive(Context c, Intent intent) {
        String a = intent.getAction();
        if (!GARDE.equals(a)) Rappels.sonner(c);
        if (Intent.ACTION_TIME_CHANGED.equals(a) || Intent.ACTION_TIMEZONE_CHANGED.equals(a) || Intent.ACTION_BOOT_COMPLETED.equals(a)) TachesWidget.rafraichir(c);
        if (!RAPPEL.equals(a)) SyncService.demarrer(c, SyncService.VERIFIER);
    }

    /** Exact, even when the phone sleeps; inexact only if the system refuses. */
    static void poser(AlarmManager am, int type, long quand, PendingIntent pi) {
        try {
            if (Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms()) {
                am.setExactAndAllowWhileIdle(type, quand, pi);
                return;
            }
        } catch (SecurityException ignored) {
            // Revoked in between.
        }
        am.setAndAllowWhileIdle(type, quand, pi);
    }
}
