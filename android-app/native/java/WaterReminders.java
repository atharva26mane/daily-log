package com.atharva.dailylog;

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Water-plan reminders that run on the phone itself, so Snooze and the boot re-arm work with the app closed.
 * Rules live in ReminderCore (tested on a JVM). This class stores the state, sets one alarm and shows notifications.
 */
public class WaterReminders {
    static final String PREFS = "dl_wp2", CH = "water_plan";
    static final String ACT_FIRE = "com.atharva.dailylog.WP2_FIRE", ACT_SNOOZE = "com.atharva.dailylog.WP2_SNOOZE";
    static final int ALARM_CODE = 7001;

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE); }

    // ---------- storage ----------
    static JSONObject itemJson(ReminderCore.Item i) throws Exception {
        JSONObject o = new JSONObject(); o.put("id", i.id); o.put("at", i.at); o.put("end", i.end); o.put("ml", i.ml); o.put("title", i.title); o.put("body", i.body); o.put("posted", i.postedAt); return o;
    }
    static ReminderCore.Item itemFrom(JSONObject o) {
        ReminderCore.Item i = new ReminderCore.Item();
        i.id = o.optInt("id"); i.at = o.optLong("at"); i.end = o.optLong("end", Long.MAX_VALUE); i.ml = o.optInt("ml"); i.title = o.optString("title", ""); i.body = o.optString("body", ""); i.postedAt = o.optLong("posted", 0);
        return i;
    }
    static ReminderCore.State load(Context c) {
        ReminderCore.State s = new ReminderCore.State();
        try {
            JSONObject o = new JSONObject(prefs(c).getString("state", "{}"));
            JSONArray a = o.optJSONArray("list"), b = o.optJSONArray("snoozes"), f = o.optJSONArray("fired");
            for (int k = 0; a != null && k < a.length(); k++) s.list.add(itemFrom(a.getJSONObject(k)));
            for (int k = 0; b != null && k < b.length(); k++) s.snoozes.add(itemFrom(b.getJSONObject(k)));
            for (int k = 0; f != null && k < f.length(); k++) { JSONArray e = f.getJSONArray(k); s.fired.add(new long[]{e.getLong(0), e.getLong(1)}); }
        } catch (Exception e) { }
        return s;
    }
    static void save(Context c, ReminderCore.State s) {
        try {
            JSONObject o = new JSONObject(); JSONArray a = new JSONArray(), b = new JSONArray(), f = new JSONArray();
            for (ReminderCore.Item i : s.list) a.put(itemJson(i));
            for (ReminderCore.Item i : s.snoozes) b.put(itemJson(i));
            for (long[] e : s.fired) { JSONArray x = new JSONArray(); x.put(e[0]); x.put(e[1]); f.put(x); }
            o.put("list", a); o.put("snoozes", b); o.put("fired", f);
            prefs(c).edit().putString("state", o.toString()).apply();
        } catch (Exception e) { }
    }
    static JSONObject plan2(Context c) { try { return new JSONObject(prefs(c).getString("plan2", "{}")); } catch (Exception e) { return new JSONObject(); } }
    /** Water the website knows about (last push) plus water added from the widgets that the app has not saved yet. */
    static List<ReminderCore.Log> logs(Context c, JSONObject p) {
        List<ReminderCore.Log> l = new ArrayList<ReminderCore.Log>();
        try { JSONArray a = p.optJSONArray("logs"); for (int k = 0; a != null && k < a.length(); k++) { JSONArray e = a.getJSONArray(k); l.add(new ReminderCore.Log(e.getLong(0), e.getInt(1))); } } catch (Exception e) { }
        try { JSONArray a = WidgetUtil.pending(c); for (int k = 0; k < a.length(); k++) { JSONArray e = a.getJSONArray(k); l.add(new ReminderCore.Log(e.getLong(0), e.getInt(1))); } } catch (Exception e) { }
        return l;
    }

    // ---------- alarm ----------
    static PendingIntent alarmIntent(Context c) {
        Intent i = new Intent(c, WaterAlarmReceiver.class); i.setAction(ACT_FIRE);
        return PendingIntent.getBroadcast(c, ALARM_CODE, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
    static void arm(Context c) {
        try {
            AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
            PendingIntent pi = alarmIntent(c); am.cancel(pi);
            long now = System.currentTimeMillis(), at = ReminderCore.nextAt(load(c), now);
            if (at <= 0) return;
            boolean exact = Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms();
            if (exact) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi); else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
        } catch (Exception e) { }
    }

    // ---------- calls from the website (through Wp2BridgePlugin) ----------
    /** A fresh plan. Snoozed reminders are not touched. */
    static void set(Context c, JSONArray items) {
        List<ReminderCore.Item> fresh = new ArrayList<ReminderCore.Item>();
        for (int k = 0; items != null && k < items.length(); k++) { JSONObject o = items.optJSONObject(k); if (o != null && o.optLong("at") > 0) fresh.add(itemFrom(o)); }
        save(c, ReminderCore.setList(load(c), fresh, System.currentTimeMillis()));
        arm(c);
    }

    // ---------- alarm rang / snooze tapped / phone restarted ----------
    static void onFire(Context c) {
        long now = System.currentTimeMillis();
        JSONObject p = plan2(c);
        ReminderCore.Fired f = ReminderCore.fire(load(c), now, logs(c, p), p.optLong("pushedAt", 0));
        save(c, f.state);
        for (ReminderCore.Item i : f.post) { if (i.postedAt <= 0) i.postedAt = now; post(c, i); }
        arm(c);
        Wp2Widgets.refresh(c);
    }
    static void onSnooze(Context c, Intent in) {
        ReminderCore.Item shown = new ReminderCore.Item();
        shown.id = in.getIntExtra("id", 0); shown.at = in.getLongExtra("at", 0); shown.end = in.getLongExtra("end", Long.MAX_VALUE);
        shown.ml = in.getIntExtra("ml", 0); shown.title = in.getStringExtra("title"); shown.body = in.getStringExtra("body"); shown.postedAt = in.getLongExtra("posted", 0);
        if (shown.title == null) shown.title = ""; if (shown.body == null) shown.body = "";
        save(c, ReminderCore.snooze(load(c), shown, System.currentTimeMillis()));
        try { ((NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE)).cancel(shown.id); } catch (Exception e) { }
        arm(c);
    }
    static void onBoot(Context c) {
        save(c, ReminderCore.boot(load(c), System.currentTimeMillis()));
        arm(c);
        Wp2Widgets.refresh(c);
    }

    // ---------- notification ----------
    static void post(Context c, ReminderCore.Item it) {
        try {
            if (Build.VERSION.SDK_INT >= 33 && c.checkSelfPermission("android.permission.POST_NOTIFICATIONS") != PackageManager.PERMISSION_GRANTED) return;
            NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
            android.app.Notification.Builder b;
            if (Build.VERSION.SDK_INT >= 26) {
                nm.createNotificationChannel(new NotificationChannel(CH, "Water plan", NotificationManager.IMPORTANCE_HIGH));
                b = new android.app.Notification.Builder(c, CH);
            } else b = new android.app.Notification.Builder(c);
            Intent sn = new Intent(c, WaterAlarmReceiver.class); sn.setAction(ACT_SNOOZE);
            sn.putExtra("id", it.id).putExtra("at", it.at).putExtra("end", it.end).putExtra("ml", it.ml).putExtra("title", it.title).putExtra("body", it.body).putExtra("posted", it.postedAt);
            PendingIntent sp = PendingIntent.getBroadcast(c, it.id, sn, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            b.setSmallIcon(c.getApplicationInfo().icon).setContentTitle(it.title).setContentText(it.body)
                .setStyle(new android.app.Notification.BigTextStyle().bigText(it.body))
                .setAutoCancel(true).setContentIntent(WidgetUtil.open(c, 7000, "water"))
                .addAction(0, "Snooze " + ReminderCore.SNOOZE_MIN + " min", sp);
            nm.notify(it.id, b.build());
        } catch (Exception e) { }
    }
}
