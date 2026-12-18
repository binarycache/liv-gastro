import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "expo-router";
import { api, errorText, Slot } from "../../src/lib/api";
import { useAuth } from "../../src/lib/auth";
import { colors } from "../../src/lib/theme";
import { ConfirmSheet } from "../../src/components/ConfirmSheet";
import { Button, EmptyState, Notice, Overline, Text, card } from "../../src/components/ui";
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

/** The range the form opens on when today has none left: late morning of the next day. */
const NEXT_DAY_PRESET = PRESETS[1];

/** "HH:mm" from minutes after midnight. */
function toTime(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/**
 * Where the add form starts: the first quick range of today that has not
 * started yet, or, late in the day, the next day. It never opens on times that
 * have already passed.
 */
function firstChoice(now: number): { date: string | null; from: number; to: number } {
  const today = clinicDate(now);
  const preset = PRESETS.find((p) => !isSlotPast(today, toTime(p.from), now));
  if (preset) return { date: null, from: preset.from, to: preset.to };
  return { date: addDays(today, 1), from: NEXT_DAY_PRESET.from, to: NEXT_DAY_PRESET.to };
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
  // The open time the doctor asked to remove, while the confirm sheet is up.
  const [removing, setRemoving] = useState<Slot | null>(null);

  // The add form: which day, from when to when, and how often.
  const [now, setNow] = useState(() => Date.now());
  const today = clinicDate(now);
  const [start] = useState(() => firstChoice(Date.now()));
  const [date, setDate] = useState<string | null>(start.date);
  const [from, setFrom] = useState(start.from);
  const [to, setTo] = useState(start.to);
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

  function confirmRemove() {
    const slot = removing;
    setRemoving(null);
    if (slot) remove(slot);
  }

  return (
    <>
      <ScrollView
        contentContainerStyle={styles.page}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={load} colors={[colors.tealDark]} />}
      >
        <View style={styles.card}>
          <Text style={styles.cardTitle} accessibilityRole="header">
            Add times
          </Text>

          <Text style={styles.label}>Day</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.dayScroller}
            contentContainerStyle={styles.dayStrip}
          >
            {dayStrip.map((d) => {
              const active = d === chosenDate;
              return (
                <Pressable
                  key={d}
                  onPress={() => setDate(d)}
                  style={[styles.chip, active && styles.selected]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                >
                  <Text style={[styles.chipText, active && styles.selectedText]}>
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
                  style={[styles.chip, active && styles.selected]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                >
                  <Text style={[styles.chipText, active && styles.selectedText]}>{p.label}</Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.steppers}>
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
                  style={[styles.chip, active && styles.selected]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                >
                  <Text style={[styles.chipText, active && styles.selectedText]}>{n} minutes</Text>
                </Pressable>
              );
            })}
          </View>

          {planned.length === 0 ? (
            <Notice tone={passed > 0 ? "warning" : "info"} style={styles.preview}>
              {passed > 0
                ? "These times have already passed. Pick a later range or another day."
                : "Every time in this range is already in your schedule."}
            </Notice>
          ) : (
            <Text style={[styles.preview, styles.previewText]}>
              {`${planned.length} new ${planned.length === 1 ? "time" : "times"} on ${formatDayLabel(chosenDate)}: ${formatTimeLabel(planned[0])} to ${formatTimeLabel(planned[planned.length - 1])}`}
            </Text>
          )}
          <Button
            label={
              planned.length > 0
                ? `Add ${planned.length} ${planned.length === 1 ? "time" : "times"}`
                : "Add times"
            }
            disabled={planned.length === 0}
            loading={saving}
            onPress={addTimes}
          />
        </View>

        {notice ? (
          <Notice tone="success" style={styles.message}>
            {notice}
          </Notice>
        ) : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {loading && !loaded ? <ActivityIndicator color={colors.tealDark} /> : null}

        <Overline>Your schedule</Overline>
        {days.length > 0 ? (
          <Text style={styles.howTo}>
            Tap an open time to remove it. A booked time stays until the visit is cancelled.
          </Text>
        ) : null}
        {loaded && days.length === 0 ? (
          <EmptyState
            icon="time-outline"
            title="No times open"
            message="Add times above so patients can book you."
          />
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
                    <View
                      key={s.id}
                      style={[styles.slot, styles.slotBooked]}
                      accessible
                      accessibilityLabel={`${formatTimeLabel(s.time)}, booked`}
                    >
                      <Ionicons name="lock-closed" size={14} color={colors.slate} />
                      <Text style={styles.slotBookedText}>{formatTimeLabel(s.time)}</Text>
                    </View>
                  ) : (
                    <Pressable
                      key={s.id}
                      style={[styles.slot, styles.slotOpen, removingId === s.id && styles.busy]}
                      disabled={removingId === s.id}
                      onPress={() => setRemoving(s)}
                      accessibilityRole="button"
                      accessibilityLabel={`Remove ${formatTimeLabel(s.time)}`}
                    >
                      <Text style={styles.slotOpenText}>{formatTimeLabel(s.time)}</Text>
                      <Ionicons name="close" size={16} color={colors.tealDark} />
                    </Pressable>
                  )
                )}
              </View>
            </View>
          );
        })}
      </ScrollView>

      <ConfirmSheet
        visible={!!removing}
        icon="alert-circle-outline"
        tone="danger"
        title="Remove this time?"
        message={
          removing
            ? `${formatTimeLabel(removing.time)} on ${formatLongDate(removing.date)} will no longer be open for booking.`
            : undefined
        }
        actions={[
          { label: "Remove", variant: "danger", onPress: confirmRemove },
          { label: "Keep it", variant: "secondary", onPress: () => setRemoving(null) },
        ]}
        onClose={() => setRemoving(null)}
      />
    </>
  );
}

/** One end of the range: its name, a minus and a plus button (48 dp each), and the time. */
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
      <Text style={styles.stepTitle}>{title}</Text>
      <Pressable
        style={({ pressed }) => [styles.stepBtn, pressed && styles.busy]}
        onPress={onLess}
        accessibilityRole="button"
        accessibilityLabel={lessLabel}
      >
        <Ionicons name="remove" size={22} color={colors.navy} />
      </Pressable>
      <Text style={styles.stepValue} accessibilityLabel={`${title} ${value}`}>
        {value}
      </Text>
      <Pressable
        style={({ pressed }) => [styles.stepBtn, pressed && styles.busy]}
        onPress={onMore}
        accessibilityRole="button"
        accessibilityLabel={moreLabel}
      >
        <Ionicons name="add" size={22} color={colors.navy} />
      </Pressable>
    </View>
  );
}

const CARD_PADDING = 14;

const styles = StyleSheet.create({
  page: { padding: 20, paddingBottom: 40 },
  card: { ...card, padding: CARD_PADDING, marginBottom: 12 },
  cardTitle: { fontSize: 18, fontWeight: "800", color: colors.navy },
  label: { marginTop: 14, marginBottom: 8, color: colors.body, fontSize: 13, fontWeight: "700" },
  // The day strip runs to the card's edges instead of stopping at its padding.
  dayScroller: { marginHorizontal: -CARD_PADDING },
  dayStrip: { gap: 8, paddingHorizontal: CARD_PADDING },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    borderRadius: 12,
    paddingHorizontal: 14,
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  chipText: { color: colors.navy, fontWeight: "700", fontSize: 14 },
  // The one selected look of every chip in the app: navy with white text.
  selected: { backgroundColor: colors.navy, borderColor: colors.navy },
  selectedText: { color: "#FFFFFF" },
  steppers: { marginTop: 14, gap: 10 },
  stepper: { flexDirection: "row", alignItems: "center", gap: 10 },
  stepTitle: { flex: 1, color: colors.body, fontSize: 14, fontWeight: "700" },
  stepBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  stepValue: { minWidth: 84, textAlign: "center", color: colors.navy, fontWeight: "800", fontSize: 16 },
  preview: { marginTop: 16, marginBottom: 12 },
  previewText: { color: colors.navy, fontWeight: "700", fontSize: 15, lineHeight: 21 },
  message: { marginBottom: 10 },
  error: { color: colors.danger, marginBottom: 8 },
  howTo: { marginTop: -4, marginBottom: 10, color: colors.body, fontSize: 14, lineHeight: 20 },
  dayHeading: { fontSize: 16, fontWeight: "800", color: colors.navy },
  dayCount: { marginTop: 2, marginBottom: 10, color: colors.body, fontSize: 13 },
  slot: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    minHeight: 48,
  },
  // Open times are teal (they can still be booked); booked ones are muted and locked.
  slotOpen: { backgroundColor: colors.tealTint, borderColor: colors.tealBorder },
  slotOpenText: { color: colors.tealDark, fontWeight: "700", fontSize: 14 },
  slotBooked: { backgroundColor: colors.slateTint, borderColor: colors.border },
  slotBookedText: { color: colors.slate, fontWeight: "700", fontSize: 14 },
  busy: { opacity: 0.5 },
});
