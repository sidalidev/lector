package com.lector.app;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.os.Build;

/** Safety net: every 15 minutes or so, if the live connection is not running. */
public class FilSync extends JobService {

    private static final int ID = 7301;

    static void programmer(Context c) {
        JobScheduler js = c.getSystemService(JobScheduler.class);
        for (JobInfo j : js.getAllPendingJobs()) if (j.getId() == ID) return;
        JobInfo.Builder b = new JobInfo.Builder(ID, new ComponentName(c, FilSync.class))
            .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
            .setPersisted(true)
            .setPeriodic(15 * 60 * 1000);
        if (Build.VERSION.SDK_INT >= 28) b.setEstimatedNetworkBytes(50_000, 5_000);
        js.schedule(b.build());
    }

    static void annuler(Context c) {
        c.getSystemService(JobScheduler.class).cancel(ID);
    }

    @Override
    public boolean onStartJob(JobParameters p) {
        if (!Coffre.actif(this)) {
            annuler(this);
            return false;
        }
        if (SyncService.vivant()) {
            SyncService.demarrer(this, SyncService.VERIFIER);
            return false;
        }
        // The system refuses the service from here: the pass still runs.
        SyncService.demarrer(this, null);
        Fond.passer(this, code -> jobFinished(p, false));
        return true;
    }

    @Override
    public boolean onStopJob(JobParameters p) {
        return true;
    }
}
