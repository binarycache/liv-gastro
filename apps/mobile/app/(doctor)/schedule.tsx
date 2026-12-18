import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "expo-router";
import { api, colors, errorText, Slot } from "../../src/lib/api";
import { useAuth } from "../../src/lib/auth";
import {
  addDays,
  clinicDate,
  formatDayHeading,
  formatDayLabel,
  formatLongDate,
  formatTimeLabel,
  isSlotPast,
} from "../../src/lib/slot-format";

/** How many coming days the day strip offers, today included. */
const DAYS_AHEAD = 14;
/** The step of the start and end buttons, and the earliest and latest time of the day. */
const STEP_MINUTES = 30;
const DAY_START = 6 * 60;
const DAY_END = 22 * 60;

const INTERVALS = [15, 30];

/** Quick ranges: one tap sets both ends. */
const PRESETS: { label: string; from: number; to: number }[] = [
  { label: "Morning 9 to 12", from: 9 * 60, to: 12 * 60 },
  { label: "Late morning 10 to 1", from: 10 * 60, to: 13 * 60 },
  { label: "Afternoon 2 to 5", from: 14 * 60, to: 17 * 60 },
  { label: "Evening 6 to 8", from: 18 * 60, to: 20 * 60 },
];

/** "HH:mm" from minutes after midnight. */
function toTime(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

type Day = { date: string; slots: Slot[] };

export default function ScheduleScreen() {
  const { token, user } = useAuth();
  const doctorId = user?.doctorId ?? "";
  const [slots, setSlots] = useState<Slot[]>([]);
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);

  // The add form: which day, from when to when, and how often.
  const [now, setNow] = useState(() => Date.now());
  const today = clinicDate(now);
  const [date, setDate] = useState<string | null>(null);
  const [from, setFrom] = useState(10 * 60);
  const [to, setTo] = useState(13 * 60);
  const [interval, setIntervalMinutes] = useState(30);
  const chosenDate = date ?? today;

  const load = useCallback(async () => {
    if (!doctorId) return;
    setLoading(true);
    setError("");
    try {
      // A time the doctor removed stays on the server for the visits that name it; it is not shown.
      setSlots((await api.doctorSlots(doctorId)).filter((s) => !s.closed));
      setLoaded(true);
    } catch (e) {
      setError(errorText(e, "Could not load your schedule."));
    } finally {
      setLoading(false);
    }
  }, [doctorId]);

  useFocusEffect(
    useCallback(() => {
      setNow(Date.now());
      load();
    }, [load])
  );

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(timer);
  }, []);

  // From today on, earliest first; days already gone are not shown.
  const days = useMemo<Day[]>(() => {
    const upcoming = slots
      .filter((s) => s.date >= today)
      .sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time));
    const out: Day[] = [];
    for (const slot of upcoming) {
      const last = out[out.length - 1];
      if (last && last.date === slot.date) last.slots.push(slot);
      else out.push({ date: slot.date, slots: [slot] });
    }
    return out;
  }, [slots, today]);

  const dayStrip = useMemo(
    () => Array.from({ length: DAYS_AHEAD }, (_, i) => addDays(today, i)),
    [today]
  );

  // The times the form would create: every step from the start up to, not
  // including, the end; times already in the schedule or already past are skipped.
  const { planned, passed } = useMemo(() => {
    const have = new Set(slots.filter((s) => s.date === chosenDate).map((s) => s.time));
    const out: string[] = [];
    let gone = 0;
    for (let m = from; m < to; m += interval) {
      const time = toTime(m);
      if (isSlotPast(chosenDate, time, now)) gone += 1;
      else if (!have.has(time)) out.push(time);
    }
    return { planned: out, passed: gone };
  }, [slots, chosenDate, from, to, interval, now]);

  function moveFrom(delta: number) {
    const next = Math.min(Math.max(from + delta, DAY_START), to - STEP_MINUTES);
    setFrom(next);
  }

  function moveTo(delta: number) {
    const next = Math.max(Math.min(to + delta, DAY_END), from + STEP_MINUTES);
    setTo(next);
  }

  async function addTimes() {
    if (!token || !doctorId || planned.length === 0) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const res = await api.addSlots(
        token,
        planned.map((time) => ({ doctorId, date: chosenDate, time }))
      );
      setNotice(
        res.created === 1
          ? `Added 1 time for ${formatLongDate(chosenDate)}.`
          : `Added ${res.created} times for ${formatLongDate(chosenDate)}.`
      );
      await load();
    } catch (e) {
      setError(errorText(e, "The times could not be added."));
    } finally {
      setSaving(false);
    }
  }

  async function remove(slot: Slot) {
    if (!token) return;
    setRemovingId(slot.id);
    setError("");
    setNotice("");
    try {
      await api.deleteSlot(token, slot.id);
      setNotice(`Removed ${formatTimeLabel(slot.time)} on ${formatLongDate(slot.date)}.`);
      await load();
    } catch (e) {
      setError(errorText(e, "The time could not be removed."));
    } finally {
      setRemovingId(null);
    }
  }

  function askRemove(slot: Slot) {
    Alert.alert(
      "Remove this time?",
      `${formatTimeLabel(slot.time)} on ${formatLongDate(slot.date)} will no longer be open for booking.`,
      [
        { text: "Keep it", style: "cancel" },
        { text: "Remove", style: "destructive", onPress: () => remove(slot) },
      ]
    );
  }

  return (
    <ScrollView
      contentContainerStyle={styles.page}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}
    >
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Add times</Text>

        <Text style={styles.label}>Day</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.dayStrip}>
          {dayStrip.map((d) => {
            const active = d === chosenDate;
            return (
              <Pressable
                key={d}
                onPress={() => setDate(d)}
                style={[styles.day, active && styles.dayActive]}
              >
                <Text style={[styles.dayText, active && styles.dayTextActive]}>
                  {d === today ? "Today" : formatDayLabel(d)}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <Text style={styles.label}>Quick times</Text>
        <View style={styles.wrap}>
          {PRESETS.map((p) => {
            const active = p.from === from && p.to === to;
            return (
              <Pressable
                key={p.label}
                onPress={() => {
                  setFrom(p.from);
                  setTo(p.to);
                }}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{p.label}</Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.rangeRow}>
          <Stepper
            title="Start"
            value={formatTimeLabel(toTime(from))}
            onLess={() => moveFrom(-STEP_MINUTES)}
            onMore={() => moveFrom(STEP_MINUTES)}
            lessLabel="Start earlier"
            moreLabel="Start later"
          />
          <Stepper
            title="End"
            value={formatTimeLabel(toTime(to))}
            onLess={() => moveTo(-STEP_MINUTES)}
            onMore={() => moveTo(STEP_MINUTES)}
            lessLabel="End earlier"
            moreLabel="End later"
          />
        </View>

        <Text style={styles.label}>One time every</Text>
        <View style={styles.wrap}>
          {INTERVALS.map((n) => {
            const active = n === interval;
            return (
              <Pressable
                key={n}
                onPress={() => setIntervalMinutes(n)}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{n} minutes</Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={styles.preview}>
          {planned.length === 0
            ? passed > 0
              ? "These times have already passed. Pick a later range or another day."
              : "Every time in this range is already in your schedule."
            : `${planned.length} new ${planned.length === 1 ? "time" : "times"} on ${formatDayLabel(chosenDate)}: ${formatTimeLabel(planned[0])} to ${formatTimeLabel(planned[planned.length - 1])}`}
        </Text>
        <Pressable
          style={[styles.btn, (planned.length === 0 || saving) && styles.btnDisabled]}
          disabled={planned.length === 0 || saving}
          onPress={addTimes}
        >
          {saving ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.btnText}>
              {planned.length > 0 ? `Add ${planned.length} ${planned.length === 1 ? "time" : "times"}` : "Add times"}
            </Text>
          )}
        </Pressable>
      </View>

      {notice ? <Text style={styles.notice}>{notice}</Text> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {loading && !loaded ? <ActivityIndicator color={colors.teal} /> : null}

      <Text style={styles.sectionTitle}>Your schedule</Text>
      {loaded && days.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>No times open</Text>
          <Text style={styles.emptyText}>Add times above so patients can book you.</Text>
        </View>
      ) : null}

      {days.map((d) => {
        const booked = d.slots.filter((s) => s.booked).length;
        const free = d.slots.length - booked;
        return (
          <View key={d.date} style={styles.card}>
            <Text style={styles.dayHeading}>{formatDayHeading(d.date, today)}</Text>
            <Text style={styles.dayCount}>
              {free} open, {booked} booked
            </Text>
            <View style={styles.wrap}>
              {d.slots.map((s) =>
                s.booked ? (
                  <View key={s.id} style={[styles.slot, styles.slotBooked]}>
                    <Ionicons name="lock-closed" size={12} color="#fff" />
                    <Text style={styles.slotBookedText}>{formatTimeLabel(s.time)}</Text>
                  </View>
                ) : (
                  <Pressable
                    key={s.id}
                    style={[styles.slot, removingId === s.id && styles.btnDisabled]}
                    disabled={removingId === s.id}
                    onPress={() => askRemove(s)}
                    accessibilityLabel={`Remove ${formatTimeLabel(s.time)}`}
                  >
                    <Text style={styles.slotText}>{formatTimeLabel(s.time)}</Text>
                    <Ionicons name="close" size={14} color="#64748b" />
                  </Pressable>
                )
              )}
            </View>
          </View>
        );
      })}
      {days.length > 0 ? (
        <Text style={styles.footnote}>
          Tap an open time to remove it. A booked time stays until the visit is cancelled.
        </Text>
      ) : null}
    </ScrollView>
  );
}

function Stepper({
  title,
  value,
  onLess,
  onMore,
  lessLabel,
  moreLabel,
}: {
  title: string;
  value: string;
  onLess: () => void;
  onMore: () => void;
  lessLabel: string;
  moreLabel: string;
}) {
  return (
    <View style={styles.stepper}>
      <Text style={styles.label}>{title}</Text>
      <View style={styles.stepperRow}>
        <Pressable style={styles.stepBtn} onPress={onLess} accessibilityLabel={lessLabel} hitSlop={6}>
          <Ionicons name="remove" size={18} color={colors.navy} />
        </Pressable>
        <Text style={styles.stepValue}>{value}</Text>
        <Pressable style={styles.stepBtn} onPress={onMore} accessibilityLabel={moreLabel} hitSlop={6}>
          <Ionicons name="add" size={18} color={colors.navy} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, paddingBottom: 40 },
  card: {
    backgroundColor: "#fff",
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  cardTitle: { fontSize: 16, fontWeight: "800", color: colors.navy },
  label: { marginTop: 12, marginBottom: 6, color: colors.body, fontSize: 12, fontWeight: "700" },
  sectionTitle: {
    marginTop: 8,
    marginBottom: 10,
    fontSize: 13,
    fontWeight: "800",
    letterSpacing: 0.6,
    textTransform: "uppercase",
    color: colors.teal,
  },
  dayStrip: { gap: 8, paddingRight: 8 },
  day: {
    borderWidth: 1,
    borderColor: "#cbd5e1",
    backgroundColor: "#fff",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  dayActive: { backgroundColor: colors.navy, borderColor: colors.navy },
  dayText: { color: colors.navy, fontWeight: "700", fontSize: 13 },
  dayTextActive: { color: "#fff" },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    borderWidth: 1,
    borderColor: "#cbd5e1",
    backgroundColor: "#fff",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  chipActive: { backgroundColor: colors.teal, borderColor: colors.teal },
  chipText: { color: colors.navy, fontWeight: "700", fontSize: 13 },
  chipTextActive: { color: "#fff" },
  rangeRow: { flexDirection: "row", gap: 16 },
  stepper: { flex: 1 },
  stepperRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  stepBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: "#cbd5e1",
    alignItems: "center",
    justifyContent: "center",
  },
  stepValue: { color: colors.navy, fontWeight: "800", fontSize: 14 },
  preview: { marginTop: 14, marginBottom: 10, color: colors.navy, fontWeight: "700" },
  btn: {
    backgroundColor: colors.teal,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: "center",
  },
  btnDisabled: { opacity: 0.5 },
  btnText: { color: "#fff", fontWeight: "700" },
  notice: { color: "#1a7670", fontWeight: "700", marginBottom: 8 },
  error: { color: "#b91c1c", marginBottom: 8 },
  empty: {
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 24,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  emptyTitle: { fontWeight: "700", color: colors.navy, marginBottom: 6 },
  emptyText: { color: colors.body, textAlign: "center" },
  dayHeading: { fontSize: 15, fontWeight: "800", color: colors.navy },
  dayCount: { marginTop: 2, marginBottom: 10, color: colors.body, fontSize: 12 },
  slot: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderWidth: 1,
    borderColor: "#cbd5e1",
    backgroundColor: "#fff",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  slotBooked: { backgroundColor: colors.navy, borderColor: colors.navy },
  slotText: { color: colors.navy, fontWeight: "700", fontSize: 13 },
  slotBookedText: { color: "#fff", fontWeight: "700", fontSize: 13 },
  footnote: { marginTop: 4, color: colors.body, fontSize: 12 },
});
