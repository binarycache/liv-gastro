import { useMemo, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from "react-native";
import type { Slot } from "../lib/api";
import { colors } from "../lib/theme";
import { formatDayLabel, formatTimeLabel } from "../lib/slot-format";
import { Button, Text } from "./ui";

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
  /**
   * The side padding of the screen around the picker: the day strip scrolls
   * under it to the screen edges instead of being cut at the padding.
   */
  bleed?: number;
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
  bleed = 20,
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
        <ActivityIndicator color={colors.tealDark} />
        <Text style={styles.muted}>Loading open times...</Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.state}>
        <Text style={styles.error}>{error}</Text>
        <Button label="Try again" onPress={onRetry} />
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
        style={{ marginHorizontal: -bleed }}
        contentContainerStyle={[styles.dayStrip, { paddingHorizontal: bleed }]}
      >
        {days.map((d) => {
          const active = d.date === day;
          return (
            <Pressable
              key={d.date}
              onPress={() => setPickedDay(d.date)}
              style={[styles.day, active && styles.selected]}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
            >
              <Text style={[styles.dayText, active && styles.selectedText]}>
                {formatDayLabel(d.date)}
              </Text>
              <Text style={[styles.dayCount, active && styles.selectedText]}>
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
              style={[styles.time, active && styles.selected]}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
            >
              <Text style={[styles.timeText, active && styles.selectedText]}>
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
  error: { color: colors.danger },
  dayStrip: { gap: 8, paddingVertical: 2 },
  day: {
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 8,
    minHeight: 56,
    justifyContent: "center",
    alignItems: "center",
    minWidth: 96,
  },
  dayText: { color: colors.navy, fontWeight: "800", fontSize: 14 },
  dayCount: { marginTop: 2, color: colors.body, fontSize: 12 },
  timeWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 14 },
  time: {
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    borderRadius: 12,
    paddingHorizontal: 14,
    minHeight: 48,
    minWidth: 88,
    alignItems: "center",
    justifyContent: "center",
  },
  timeText: { color: colors.navy, fontWeight: "700", fontSize: 14 },
  // The one selected look of every chip in the app: navy with white text.
  selected: { backgroundColor: colors.navy, borderColor: colors.navy },
  selectedText: { color: "#FFFFFF" },
});
