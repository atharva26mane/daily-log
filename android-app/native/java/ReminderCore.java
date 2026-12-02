package com.atharva.dailylog;

import java.util.ArrayList;
import java.util.List;

/**
 * Water-plan reminder rules. Plain Java: no Android classes, so it is tested on a normal JVM
 * (tests/native/ReminderCoreTest.java). The Android side (WaterReminders) only stores, schedules and posts.
 * Keep the constants equal to the website (index.html, window.__wp2.C); tests/native-constants-test.js checks that.
 */
final class ReminderCore {
    static final int SNOOZE_MIN = 15;          // snooze length
    static final int COVER_MIN = 15;           // water drunk up to 15 min before a slot counts for that slot
    static final int COVER_PCT = 50;           // ...when it is at least 50% of the planned ml
    static final long LATE_SNOOZE_MS = 60 * 60000L; // a snoozed reminder older than 1 hour after its time is dropped
    static final int KEEP_FIRED = 60;

    static final class Item {
        int id; long at; long end; int ml; String title = "", body = "";
        long postedAt;                          // snoozed items: when the notification was first shown
        Item copy() { Item i = new Item(); i.id = id; i.at = at; i.end = end; i.ml = ml; i.title = title; i.body = body; i.postedAt = postedAt; return i; }
    }
    static final class Log { final long at; final int ml; Log(long at, int ml) { this.at = at; this.ml = ml; } }
    static final class State {
        List<Item> list = new ArrayList<Item>();      // plan reminders from the website (replaced on every rebuild)
        List<Item> snoozes = new ArrayList<Item>();   // snoozed reminders (never touched by a rebuild)
        List<long[]> fired = new ArrayList<long[]>(); // {id, at} of reminders already shown
        State copy() {
            State s = new State();
            for (Item i : list) s.list.add(i.copy());
            for (Item i : snoozes) s.snoozes.add(i.copy());
            for (long[] f : fired) s.fired.add(new long[]{f[0], f[1]});
            return s;
        }
    }
    static final class Fired { List<Item> post = new ArrayList<Item>(); State state; }

    private static boolean has(List<long[]> l, int id) { for (long[] f : l) if (f[0] == id) return true; return false; }

    /** The website sent a fresh plan. Snoozed reminders and already-shown ones are left alone. */
    static State setList(State s, List<Item> fresh, long now) {
        State n = s.copy(); n.list = new ArrayList<Item>();
        for (Item i : fresh) {
            if (i.end <= now) continue;               // slot already over
            if (has(n.fired, i.id)) continue;         // already shown
            n.list.add(i.copy());
        }
        return n;
    }

    /** Water logged for this slot means the reminder is not needed. */
    static boolean covered(Item it, List<Log> logs, long now, long pushedAt) {
        long lo = it.at - COVER_MIN * 60000L;
        if (it.at <= now) lo = Math.max(lo, pushedAt); // the plan already counts what was logged before it was pushed
        long sum = 0;
        for (Log l : logs) if (l.at >= lo && l.at <= now) sum += l.ml;
        return it.ml > 0 && sum * 100 >= (long) it.ml * COVER_PCT;
    }

    /** Reminders due now. Returns what to show and the new state. */
    static Fired fire(State s, long now, List<Log> logs, long pushedAt) {
        State n = s.copy(); Fired f = new Fired(); f.state = n;
        Item latest = null;
        List<Item> keep = new ArrayList<Item>();
        for (Item i : n.list) {
            if (i.at > now) { keep.add(i); continue; }
            if (now >= i.end) continue;                          // stale: that slot has passed
            if (covered(i, logs, now, pushedAt)) { remember(n, i); continue; } // already drunk
            if (latest == null || i.at > latest.at) { if (latest != null) remember(n, latest); latest = i; } else remember(n, i);
        }
        n.list = keep;
        if (latest != null) { f.post.add(latest); remember(n, latest); }
        List<Item> sn = new ArrayList<Item>();
        for (Item i : n.snoozes) {
            if (i.at > now) { sn.add(i); continue; }
            if (now - i.at > LATE_SNOOZE_MS) continue;           // too old
            boolean drank = false;
            for (Log l : logs) if (l.at >= i.postedAt && l.at <= now) { drank = true; break; }
            if (drank) continue;                                  // you drank since the first alert
            f.post.add(i.copy());
        }
        n.snoozes = sn;
        return f;
    }
    private static void remember(State n, Item i) {
        n.fired.add(new long[]{i.id, i.at});
        while (n.fired.size() > KEEP_FIRED) n.fired.remove(0);
    }

    /** The user tapped Snooze on a shown reminder. */
    static State snooze(State s, Item shown, long now) {
        State n = s.copy();
        for (int k = n.snoozes.size() - 1; k >= 0; k--) if (n.snoozes.get(k).id == shown.id) n.snoozes.remove(k);
        Item i = shown.copy(); i.at = now + SNOOZE_MIN * 60000L; i.end = Long.MAX_VALUE;
        if (i.postedAt <= 0) i.postedAt = now;
        n.snoozes.add(i);
        return n;
    }

    /** After a restart: drop what is stale, keep the rest. Due reminders fire on the next alarm. */
    static State boot(State s, long now) {
        State n = s.copy();
        List<Item> l = new ArrayList<Item>();
        for (Item i : n.list) if (i.end > now) l.add(i);
        n.list = l;
        List<Item> sn = new ArrayList<Item>();
        for (Item i : n.snoozes) if (now - i.at <= LATE_SNOOZE_MS) sn.add(i);
        n.snoozes = sn;
        return n;
    }

    /** When the next alarm should ring (0 = nothing to schedule). Something already due rings at once. */
    static long nextAt(State s, long now) {
        long best = 0;
        for (Item i : s.list) if (i.end > now && (best == 0 || i.at < best)) best = i.at;
        for (Item i : s.snoozes) if (best == 0 || i.at < best) best = i.at;
        return best == 0 ? 0 : Math.max(best, now + 1000);
    }
}
