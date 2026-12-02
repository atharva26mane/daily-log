package com.atharva.dailylog;

import java.util.ArrayList;
import java.util.List;

/** Run: bash tests/native/run.sh  (plain JDK, no Android needed) */
public class ReminderCoreTest {
    static int bad = 0;
    static void t(String name, boolean ok) { if (!ok) bad++; System.out.println((ok ? "PASS " : "FAIL ") + name); }
    static final long MIN = 60000L, H = 60 * MIN, T0 = 1_000_000_000_000L; // T0 = "10:00"
    static ReminderCore.Item item(int id, long at, int ml) { ReminderCore.Item i = new ReminderCore.Item(); i.id = id; i.at = at; i.end = at + 60 * MIN; i.ml = ml; i.title = "Water: " + ml + " ml"; return i; }
    static List<ReminderCore.Item> L(ReminderCore.Item... a) { List<ReminderCore.Item> l = new ArrayList<ReminderCore.Item>(); for (ReminderCore.Item i : a) l.add(i); return l; }
    static List<ReminderCore.Log> logs(long... a) { List<ReminderCore.Log> l = new ArrayList<ReminderCore.Log>(); for (int i = 0; i < a.length; i += 2) l.add(new ReminderCore.Log(a[i], (int) a[i + 1])); return l; }

    public static void main(String[] x) {
        ReminderCore.State s = new ReminderCore.State();
        s = ReminderCore.setList(s, L(item(1, T0 + 30 * MIN, 170), item(2, T0 + 90 * MIN, 170), item(3, T0 + 150 * MIN, 170)), T0);

        // 1. snooze: 15 minutes later, with the original post time kept
        ReminderCore.Item shown = item(1, T0 + 30 * MIN, 170);
        ReminderCore.State sn = ReminderCore.snooze(s, shown, T0 + 31 * MIN);
        t("1  snooze sets the alert 15 minutes from now", sn.snoozes.size() == 1 && sn.snoozes.get(0).at == T0 + 46 * MIN && ReminderCore.SNOOZE_MIN == 15);

        // 2. a schedule rebuild (app open, a log, a signal, a check-in) must not cancel or move it
        ReminderCore.State r1 = ReminderCore.setList(sn, L(item(2, T0 + 90 * MIN, 190), item(3, T0 + 150 * MIN, 190)), T0 + 40 * MIN);
        t("2a rebuild with a different plan: snooze still there, same time", r1.snoozes.size() == 1 && r1.snoozes.get(0).at == T0 + 46 * MIN && r1.snoozes.get(0).id == 1);
        ReminderCore.State r2 = ReminderCore.setList(sn, new ArrayList<ReminderCore.Item>(), T0 + 40 * MIN);
        t("2b rebuild with an EMPTY plan: snooze still there", r2.snoozes.size() == 1 && r2.snoozes.get(0).at == T0 + 46 * MIN);
        ReminderCore.State r3 = ReminderCore.setList(sn, L(item(1, T0 + 30 * MIN, 170), item(2, T0 + 90 * MIN, 170)), T0 + 32 * MIN);
        t("2c rebuild that still lists the snoozed slot: no second copy, not moved", r3.snoozes.size() == 1 && r3.snoozes.get(0).at == T0 + 46 * MIN && r3.list.size() == 2);
        ReminderCore.State r4 = sn;
        for (int k = 0; k < 20; k++) r4 = ReminderCore.setList(r4, L(item(2 + k % 2, T0 + 90 * MIN, 150 + k)), T0 + 35 * MIN);
        t("2d twenty rebuilds in a row: snooze untouched", r4.snoozes.size() == 1 && r4.snoozes.get(0).at == T0 + 46 * MIN);
        t("2e the next alarm is still the snooze (46 min) after rebuilds", ReminderCore.nextAt(r1, T0 + 40 * MIN) == T0 + 46 * MIN);

        // 3. the snooze fires at its time, not before
        ReminderCore.Fired early = ReminderCore.fire(r1, T0 + 45 * MIN, logs(), T0);
        ReminderCore.Fired on = ReminderCore.fire(r1, T0 + 46 * MIN, logs(), T0);
        t("3  snooze does not fire early, fires on time, then is gone", early.post.isEmpty() && on.post.size() == 1 && on.post.get(0).id == 1 && on.state.snoozes.isEmpty());

        // 4. you drank after the first alert: the snooze is dropped
        ReminderCore.Fired drank = ReminderCore.fire(r1, T0 + 46 * MIN, logs(T0 + 40 * MIN, 200), T0);
        t("4  water logged after the first alert cancels the snooze", drank.post.isEmpty() && drank.state.snoozes.isEmpty());

        // 5. already logged before the reminder time: skip it (50% of the planned ml within 15 min before the slot)
        ReminderCore.State c = ReminderCore.setList(new ReminderCore.State(), L(item(7, T0 + 60 * MIN, 200)), T0);
        ReminderCore.Fired sk = ReminderCore.fire(c, T0 + 60 * MIN, logs(T0 + 50 * MIN, 120), T0 + 10 * MIN);
        t("5a 120 ml logged 10 min before the 200 ml slot: reminder skipped", sk.post.isEmpty());
        ReminderCore.Fired no = ReminderCore.fire(c, T0 + 60 * MIN, logs(T0 + 50 * MIN, 60), T0 + 10 * MIN);
        t("5b only 60 ml logged: reminder still fires", no.post.size() == 1);
        ReminderCore.Fired old = ReminderCore.fire(c, T0 + 60 * MIN, logs(T0 + 20 * MIN, 500), T0 + 10 * MIN);
        t("5c 500 ml logged 40 min before (outside the 15 min cover): reminder still fires", old.post.size() == 1);
        ReminderCore.Fired pre = ReminderCore.fire(c, T0 + 60 * MIN, logs(T0 + 58 * MIN, 120), T0 + 59 * MIN);
        t("5d log made BEFORE the plan was pushed is already counted by the plan, so it does not skip twice", pre.post.size() == 1);

        // 6. stale plan after a restart
        ReminderCore.State b = ReminderCore.setList(new ReminderCore.State(), L(item(1, T0 + 30 * MIN, 170), item(2, T0 + 90 * MIN, 170), item(3, T0 + 150 * MIN, 170)), T0);
        ReminderCore.State bs = ReminderCore.snooze(b, item(1, T0 + 30 * MIN, 170), T0 + 31 * MIN);
        ReminderCore.State boot1 = ReminderCore.boot(bs, T0 + 110 * MIN);
        t("6a phone off, back after 1 h 50: the slot that is over is dropped, the current one is kept", boot1.list.size() == 2 && boot1.list.get(0).id == 2);
        ReminderCore.Fired bf = ReminderCore.fire(boot1, T0 + 110 * MIN, logs(), T0);
        t("6b fires once for the slot we are in (id 2), old snooze (1 h+ late) is dropped, slot 3 waits", bf.post.size() == 1 && bf.post.get(0).id == 2 && bf.state.snoozes.isEmpty() && bf.state.list.size() == 1);
        ReminderCore.State boot2 = ReminderCore.boot(bs, T0 + 400 * MIN);
        t("6c phone off all day: nothing left to fire", boot2.list.isEmpty() && boot2.snoozes.isEmpty() && ReminderCore.nextAt(boot2, T0 + 400 * MIN) == 0);
        ReminderCore.Fired none = ReminderCore.fire(ReminderCore.boot(b, T0 + 400 * MIN), T0 + 400 * MIN, logs(), T0);
        t("6d stale reminders never fire", none.post.isEmpty());

        // 7. several due at once (phone was asleep): only the newest one rings
        ReminderCore.State m = ReminderCore.setList(new ReminderCore.State(), L(item(1, T0 + 0, 170), item(2, T0 + 60 * MIN, 170)), T0 - 10 * MIN);
        ReminderCore.Fired two = ReminderCore.fire(m, T0 + 61 * MIN, logs(), T0 - 10 * MIN);
        t("7  two due reminders in different slots: slot 1 is over (stale), only slot 2 rings", two.post.size() == 1 && two.post.get(0).id == 2);

        // 8. a reminder is shown once, even if the website sends it again
        ReminderCore.State one = ReminderCore.fire(ReminderCore.setList(new ReminderCore.State(), L(item(9, T0 + 10 * MIN, 170)), T0), T0 + 10 * MIN, logs(), T0).state;
        ReminderCore.State again = ReminderCore.setList(one, L(item(9, T0 + 10 * MIN, 170)), T0 + 11 * MIN);
        t("8  a reminder that already rang is not re-added by a later rebuild", again.list.isEmpty());

        // 9. snooze again from the snoozed alert
        ReminderCore.State s2 = ReminderCore.snooze(sn, sn.snoozes.get(0), T0 + 47 * MIN);
        t("9  snooze again: one snooze only, moved to +15, original post time kept", s2.snoozes.size() == 1 && s2.snoozes.get(0).at == T0 + 62 * MIN && s2.snoozes.get(0).postedAt == T0 + 31 * MIN);

        // 10. a rebuild drops reminders for slots that are over
        ReminderCore.State past = ReminderCore.setList(new ReminderCore.State(), L(item(1, T0 - 120 * MIN, 170), item(2, T0 + 60 * MIN, 170)), T0);
        t("10 slots already over are not stored", past.list.size() == 1 && past.list.get(0).id == 2);

        System.out.println(bad == 0 ? "ALL PASSED" : bad + " FAILED");
        System.exit(bad == 0 ? 0 : 1);
    }
}
