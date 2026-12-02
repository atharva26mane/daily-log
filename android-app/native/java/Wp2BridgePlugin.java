package com.atharva.dailylog;

import android.content.Context;
import android.content.SharedPreferences;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONArray;

/** New in app level 4. An older app does not have this plugin, so the website never calls it (see __wp2native in index.html). */
@CapacitorPlugin(name = "Wp2Bridge")
public class Wp2BridgePlugin extends Plugin {
    @PluginMethod
    public void info(PluginCall call) {
        JSObject o = new JSObject(); o.put("level", WidgetUtil.LEVEL); o.put("snoozeMin", ReminderCore.SNOOZE_MIN); call.resolve(o);
    }

    /** The plan's reminders: JSON array of {id, at, end, ml, title, body}. Replaces the list; snoozes stay. */
    @PluginMethod
    public void setReminders(PluginCall call) {
        try { WaterReminders.set(getContext(), new JSONArray(call.getString("json", "[]"))); } catch (Exception e) { }
        call.resolve();
    }

    /** The plan for the new widgets and the reminder checks: {pushedAt, key, goal, drunk, status, message, slots:[[start,end,ml,meal]], logs:[[ms,ml]], sig:{kind:[v,ms]}} */
    @PluginMethod
    public void update(PluginCall call) {
        getContext().getSharedPreferences(WaterReminders.PREFS, Context.MODE_PRIVATE).edit().putString("plan2", call.getString("json", "{}")).apply();
        Wp2Widgets.refresh(getContext());
        call.resolve();
    }

    /** Body-signal answers tapped on Widget B while the app was closed: [[ms, kind, v], ...]. Cleared once read. */
    @PluginMethod
    public void takeSignals(PluginCall call) {
        SharedPreferences p = getContext().getSharedPreferences(WaterReminders.PREFS, Context.MODE_PRIVATE);
        String list = p.getString("pendingSig", "[]");
        p.edit().putString("pendingSig", "[]").apply();
        JSObject o = new JSObject(); o.put("list", list); call.resolve(o);
    }
}
