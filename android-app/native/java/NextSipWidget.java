package com.atharva.dailylog;

import android.appwidget.AppWidgetManager;
import android.content.Context;
import android.content.Intent;

/** Widget A: the next planned sip. One tap logs the planned amount (same path as the other water widgets), no limit. */
public class NextSipWidget extends android.appwidget.AppWidgetProvider {
    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        for (int id : ids) Wp2Widgets.nextSip(c, m, id);
        Wp2Widgets.tick(c, true);
    }

    @Override
    public void onReceive(Context c, Intent i) {
        if (Wp2Widgets.ACT_TICK.equals(i.getAction())) { Wp2Widgets.refresh(c); return; }
        if (WidgetUtil.handle(c, i)) { Wp2Widgets.refresh(c); return; }   // ADD_WATER: saved with its real time, shown in the app at next open
        super.onReceive(c, i);
    }
}
