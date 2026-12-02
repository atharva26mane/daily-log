package com.atharva.dailylog;

import android.appwidget.AppWidgetManager;
import android.content.Context;
import android.content.Intent;

/** Widget B: body signals. Tap urine, lips or sweat, then tap the answer. Saved without opening the app. */
public class SignalsWidget extends android.appwidget.AppWidgetProvider {
    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        for (int id : ids) Wp2Widgets.signals(c, m, id);
        Wp2Widgets.tick(c, true);
    }

    @Override
    public void onReceive(Context c, Intent i) {
        if (Wp2Widgets.handleSignal(c, i)) return;
        if (Wp2Widgets.ACT_TICK.equals(i.getAction())) { Wp2Widgets.refresh(c); return; }
        super.onReceive(c, i);
    }
}
