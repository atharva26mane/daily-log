package com.atharva.dailylog;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** The plan alarm rang, or Snooze was tapped on a reminder. Works with the app closed. */
public class WaterAlarmReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent i) {
        String a = i == null ? null : i.getAction();
        if (WaterReminders.ACT_FIRE.equals(a)) WaterReminders.onFire(c);
        else if (WaterReminders.ACT_SNOOZE.equals(a)) WaterReminders.onSnooze(c, i);
    }
}
