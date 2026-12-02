package com.atharva.dailylog;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.view.View;
import android.widget.RemoteViews;
import android.widget.Toast;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

/** The two new widgets: "Next sip" (Widget A) and "Body signals" (Widget B). The five older widgets are not touched. */
public class Wp2Widgets {
    static final String ACT_TICK = "com.atharva.dailylog.WP2_TICK", ACT_SEL = "com.atharva.dailylog.WP2_SEL", ACT_SIG = "com.atharva.dailylog.WP2_SIG";
    static final long SIGNAL_TTL_MS = 180 * 60000L;       // same as the website (SIGNAL_TTL_MIN)
    // same kinds, order and words as the website (window.__wp2.NAMES): urine whitish to dark yellow
    static final String[] KINDS = {"urine", "lips", "sweat"};
    static final String[] LABEL = {"Urine", "Lips", "Sweat"};
    static final String[][] OPTS = {{"Whitish", "Light", "Yellow", "Dark yellow"}, {"Fine", "Dry"}, {"Little", "Some", "Heavy"}};
    static final int[] FACTOR_IDS = {R.id.sg_f0, R.id.sg_f1, R.id.sg_f2};
    static final int[] OPT_IDS = {R.id.sg_o0, R.id.sg_o1, R.id.sg_o2, R.id.sg_o3};

    static SharedPreferences prefs(Context c) { return WaterReminders.prefs(c); }

    // ---------- Widget A: next planned sip ----------
    static void nextSip(Context c, AppWidgetManager m, int id) {
        long now = System.currentTimeMillis();
        JSONObject d = WaterReminders.plan2(c);
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_nextsip);
        v.setOnClickPendingIntent(R.id.ns_root, WidgetUtil.open(c, 30, "water"));
        ReminderCore.Item nx = null;
        try {
            JSONArray sl = d.optJSONArray("slots");
            List<ReminderCore.Log> logs = WaterReminders.logs(c, d);
            long pushed = d.optLong("pushedAt", 0);
            for (int k = 0; sl != null && k < sl.length(); k++) {
                JSONArray s = sl.getJSONArray(k);
                ReminderCore.Item it = new ReminderCore.Item(); it.at = s.getLong(0); it.end = s.getLong(1); it.ml = s.getInt(2);
                if (it.end <= now || it.ml <= 0) continue;
                if (ReminderCore.covered(it, logs, now, pushed)) continue;   // already drunk for this slot
                nx = it; break;
            }
        } catch (Exception e) { nx = null; }
        if (nx != null) {
            boolean due = nx.at <= now;
            v.setTextViewText(R.id.ns_title, (due ? "Now" : WidgetUtil.hm(nx.at)) + "  ·  " + nx.ml + " ml");
            String sub = WidgetUtil.sipText(nx.ml);
            String msg = d.optString("message", "");
            v.setTextViewText(R.id.ns_sub, msg.length() > 0 && msg.startsWith("Slow down") ? msg : sub + (due ? ", due now" : ", " + WidgetUtil.inText((nx.at - now) / 60000.0)));
            v.setTextViewText(R.id.ns_btn, "Drank " + nx.ml + " ml");
            v.setViewVisibility(R.id.ns_btn, View.VISIBLE);
            v.setOnClickPendingIntent(R.id.ns_btn, WidgetUtil.addIntent(c, NextSipWidget.class, 31, nx.ml));
        } else {
            String st = d.optString("status", "");
            v.setTextViewText(R.id.ns_title, d.length() == 0 ? "Next sip" : "done".equals(st) ? "Goal reached" : "closed".equals(st) ? "No more sips today" : "Nothing planned");
            String msg = d.optString("message", "");
            v.setTextViewText(R.id.ns_sub, d.length() == 0 ? "Open Daily Log to start your plan" : msg.length() > 0 ? msg : "Sip only when you feel thirsty");
            v.setViewVisibility(R.id.ns_btn, View.GONE);
        }
        m.updateAppWidget(id, v);
    }

    // ---------- Widget B: body signals ----------
    static int kindIndex(String k) { for (int i = 0; i < KINDS.length; i++) if (KINDS[i].equals(k)) return i; return -1; }
    static String selected(Context c) { return prefs(c).getString("sigSel", ""); }

    /** Newest answer per kind from the app (last push) and from taps not yet saved in the app. {kind: [v, ms]} */
    static JSONObject answers(Context c) {
        JSONObject out = new JSONObject();
        long now = System.currentTimeMillis();
        try {
            JSONObject sg = WaterReminders.plan2(c).optJSONObject("sig");
            for (int i = 0; sg != null && i < KINDS.length; i++) { JSONArray a = sg.optJSONArray(KINDS[i]); if (a != null) out.put(KINDS[i], a); }
            JSONArray pend = new JSONArray(prefs(c).getString("pendingSig", "[]"));
            for (int k = 0; k < pend.length(); k++) {
                JSONArray e = pend.getJSONArray(k); String kind = e.getString(1);
                JSONArray cur = out.optJSONArray(kind);
                if (cur == null || e.getLong(0) >= cur.getLong(1)) { JSONArray n = new JSONArray(); n.put(e.getInt(2)); n.put(e.getLong(0)); out.put(kind, n); }
            }
        } catch (Exception e) { }
        return out;
    }

    static void signals(Context c, AppWidgetManager m, int id) {
        long now = System.currentTimeMillis();
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_signals);
        String sel = selected(c); int si = kindIndex(sel);
        JSONObject ans = answers(c);
        for (int i = 0; i < 3; i++) {
            String txt = LABEL[i];
            JSONArray a = ans.optJSONArray(KINDS[i]);
            if (a != null && now - a.optLong(1) <= SIGNAL_TTL_MS && a.optInt(0) >= 0 && a.optInt(0) < OPTS[i].length) txt += "\n" + OPTS[i][a.optInt(0)];
            v.setTextViewText(FACTOR_IDS[i], txt);
            boolean on = i == si;
            v.setInt(FACTOR_IDS[i], "setBackgroundResource", on ? R.drawable.widget_btn : R.drawable.widget_btn2);
            v.setTextColor(FACTOR_IDS[i], on ? Color.rgb(253, 248, 227) : WidgetUtil.FOREST);
            Intent in = new Intent(c, SignalsWidget.class); in.setAction(ACT_SEL); in.putExtra("k", KINDS[i]);
            v.setOnClickPendingIntent(FACTOR_IDS[i], PendingIntent.getBroadcast(c, 41 + i, in, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        }
        v.setOnClickPendingIntent(R.id.sg_title, WidgetUtil.open(c, 40, "water"));
        if (si < 0) {
            v.setViewVisibility(R.id.sg_row, View.GONE);
            v.setTextViewText(R.id.sg_hint, "Tap one to answer");
        } else {
            v.setViewVisibility(R.id.sg_row, View.VISIBLE);
            v.setTextViewText(R.id.sg_hint, LABEL[si] + ": tap your answer");
            for (int j = 0; j < 4; j++) {
                if (j >= OPTS[si].length) { v.setViewVisibility(OPT_IDS[j], View.GONE); continue; }
                v.setViewVisibility(OPT_IDS[j], View.VISIBLE);
                v.setTextViewText(OPT_IDS[j], OPTS[si][j]);
                Intent in = new Intent(c, SignalsWidget.class); in.setAction(ACT_SIG); in.putExtra("k", KINDS[si]); in.putExtra("v", j);
                v.setOnClickPendingIntent(OPT_IDS[j], PendingIntent.getBroadcast(c, 100 + si * 10 + j, in, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
            }
        }
        m.updateAppWidget(id, v);
    }

    /** Taps on Widget B. Answers are kept with their real time until the app opens and saves them. */
    static boolean handleSignal(Context c, Intent i) {
        String a = i.getAction();
        if (ACT_SEL.equals(a)) {
            String k = i.getStringExtra("k"); if (k == null || kindIndex(k) < 0) return true;
            prefs(c).edit().putString("sigSel", k.equals(selected(c)) ? "" : k).apply();
            refresh(c); return true;
        }
        if (ACT_SIG.equals(a)) {
            String k = i.getStringExtra("k"); int v = i.getIntExtra("v", -1), ki = kindIndex(k);
            if (ki >= 0 && v >= 0 && v < OPTS[ki].length) {
                try {
                    JSONArray list = new JSONArray(prefs(c).getString("pendingSig", "[]")), e = new JSONArray();
                    e.put(System.currentTimeMillis()); e.put(k); e.put(v); list.put(e);
                    prefs(c).edit().putString("pendingSig", list.toString()).putString("sigSel", "").apply();
                    Toast.makeText(c, "Saved: " + LABEL[ki] + " " + OPTS[ki][v].toLowerCase(java.util.Locale.US), Toast.LENGTH_SHORT).show();
                } catch (Exception e) { }
            }
            refresh(c); return true;
        }
        return false;
    }

    public static void refresh(Context c) {
        try {
            AppWidgetManager m = AppWidgetManager.getInstance(c);
            int[] a = m.getAppWidgetIds(new ComponentName(c, NextSipWidget.class));
            int[] b = m.getAppWidgetIds(new ComponentName(c, SignalsWidget.class));
            for (int id : a) nextSip(c, m, id);
            for (int id : b) signals(c, m, id);
            tick(c, a.length + b.length > 0);
        } catch (Exception e) { }
    }

    /** Keeps "next sip" fresh about every 15 minutes. Does not wake the phone. */
    static void tick(Context c, boolean on) {
        try {
            AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
            Intent i = new Intent(c, NextSipWidget.class); i.setAction(ACT_TICK);
            PendingIntent pi = PendingIntent.getBroadcast(c, 98, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            if (on) am.setInexactRepeating(AlarmManager.RTC, System.currentTimeMillis() + AlarmManager.INTERVAL_FIFTEEN_MINUTES, AlarmManager.INTERVAL_FIFTEEN_MINUTES, pi);
            else am.cancel(pi);
        } catch (Exception e) { }
    }
}
