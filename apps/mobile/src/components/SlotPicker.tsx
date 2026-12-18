import { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { colors, Slot } from "../lib/api";
import { formatDayLabel, formatTimeLabel } from "../lib/slot-format";

type Props = {
  /** Free, future slots of one doctor, earliest first (GET /api/schedules?available=1). */
  slots: Slot[];
  loading: boolean;
  error: string;
  /** The chosen slot, or null. */
  selectedSlotId: string | null;
  onSelect: (slot: Slot) => void;
  onRetry: () => void;
  /** Shown when the doctor has no free time at all. */
  emptyText?: string;
};

type Day = { date: string; slots: Slot[] };

/** The days that still have a free time, in order, each with its slots. */
function groupByDay(slots: Slot[]): Day[] {
  const days: Day[] = [];
  for (const slot of slots) {
    const last = days[days.length - 1];
    if (last && last.date === slot.date) {
      last.slots.push(slot);
    } else {
      days.push({ date: slot.date, slots: [slot] });
    }
  }
  return days;
}

/**
 * The slot picker shared by the booking flow and Reschedule: a horizontal strip
 * of the coming days that have a free time, then the free times of that day.
 * The shown day is derived, not stored: the chosen slot's day wins, then the
 * day the patient tapped, then the first day with a free time.
 */
export function SlotPicker({
  slots,
  loading,
  error,
  selectedSlotId,
  onSelect,
  onRetry,
  emptyText = "No open times right now. Please check back soon.",
}: Props) {
  const days = useMemo(() => groupByDay(slots), [slots]);
  const [pickedDay, setPickedDay] = useState<string | null>(null);

  const chosen = slots.find((s) => s.id === selectedSlotId);
  const day =
    (chosen && days.some((d) => d.date === chosen.date) ? chosen.date : null) ??
    (pickedDay && days.some((d) => d.date === pickedDay) ? pickedDay : null) ??
    days[0]?.date ??
    null;

  if (loading) {
    return (
      <View style={styles.state}>
        <ActivityIndicator color={colors.teal} />
        <Text style={styles.muted}>Loading open times...</Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.state}>
        <Text style={styles.error}>{error}</Text>
        <Pressable style={styles.retry} onPress={onRetry}>
          <Text style={styles.retryText}>Try again</Text>
        </Pressable>
      </View>
    );
  }

  if (days.length === 0) {
    return (
      <View style={styles.state}>
        <Text style={styles.muted}>{emptyText}</Text>
      </View>
    );
  }

  const times = days.find((d) => d.date === day)?.slots ?? days[0].slots;

  return (
    <View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.dayStrip}
      >
        {days.map((d) => {
          const active = d.date === day;
          return (
            <Pressable
              key={d.date}
              onPress={() => setPickedDay(d.date)}
              style={[styles.day, active && styles.dayActive]}
            >
              <Text style={[styles.dayText, active && styles.dayTextActive]}>
                {formatDayLabel(d.date)}
              </Text>
              <Text style={[styles.dayCount, active && styles.dayTextActive]}>
                {d.slots.length === 1 ? "1 time" : `${d.slots.length} times`}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <View style={styles.timeWrap}>
        {times.map((slot) => {
          const active = slot.id === selectedSlotId;
          return (
            <Pressable
              key={slot.id}
              onPress={() => onSelect(slot)}
              style={[styles.time, active && styles.timeActive]}
            >
              <Text style={[styles.timeText, active && styles.timeTextActive]}>
                {formatTimeLabel(slot.time)}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  state: { alignItems: "flex-start", gap: 10, paddingVertical: 6 },
  muted: { color: colors.body },
  error: { color: "#b91c1c" },
  retry: {
    backgroundColor: colors.teal,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  retryText: { color: "#fff", fontWeight: "700" },
  dayStrip: { gap: 8, paddingVertical: 2, paddingRight: 8 },
  day: {
    borderWidth: 1,
    borderColor: "#cbd5e1",
    backgroundColor: "#fff",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    alignItems: "center",
    minWidth: 96,
  },
  dayActive: { backgroundColor: colors.navy, borderColor: colors.navy },
  dayText: { color: colors.navy, fontWeight: "800", fontSize: 13 },
  dayCount: { marginTop: 3, color: colors.body, fontSize: 11 },
  dayTextActive: { color: "#fff" },
  timeWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 14 },
  time: {
    borderWidth: 1,
    borderColor: "#cbd5e1",
    backgroundColor: "#fff",
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  timeActive: { backgroundColor: colors.teal, borderColor: colors.teal },
  timeText: { color: colors.navy, fontWeight: "700", fontSize: 13 },
  timeTextActive: { color: "#fff" },
});
