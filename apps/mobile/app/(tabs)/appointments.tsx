import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  api,
  Appointment,
  Department,
  Doctor,
  Slot,
  errorText,
  isConflict,
} from "../../src/lib/api";
import { useAuth } from "../../src/lib/auth";
import { colors } from "../../src/lib/theme";
import { SlotPicker } from "../../src/components/SlotPicker";
import { ClinicSummary } from "../../src/components/ClinicSummary";
import { ConfirmSheet } from "../../src/components/ConfirmSheet";
import { VisitCard, visitText } from "../../src/components/VisitCard";
import { Button, EmptyState, Overline, Text } from "../../src/components/ui";
import {
  formatClinicTime,
  formatDayLabel,
  formatLongDate,
  formatTimeLabel,
  isSlotPast,
} from "../../src/lib/slot-format";
import { LIVE, isCurrent, joinState } from "../../src/lib/visits";

/** A live visit whose time has not passed yet: it can still be moved or cancelled. */
function isUpcoming(a: Appointment): boolean {
  if (!LIVE.includes(a.status)) return false;
  if (!a.slot) return true;
  return !isSlotPast(a.slot.date, a.slot.time);
}

/** Upcoming first (soonest first), then past (most recent first). */
function split(
  items: Appointment[],
  now: number
): { upcoming: Appointment[]; past: Appointment[] } {
  const upcoming = items
    .filter((a) => isCurrent(a, now))
    .sort((a, b) => (a.slot?.date ?? "").localeCompare(b.slot?.date ?? "") ||
      (a.slot?.time ?? "").localeCompare(b.slot?.time ?? ""));
  const past = items
    .filter((a) => !isCurrent(a, now))
    .sort((a, b) => (b.slot?.date ?? "").localeCompare(a.slot?.date ?? "") ||
      (b.slot?.time ?? "").localeCompare(a.slot?.time ?? ""));
  return { upcoming, past };
}

export default function AppointmentsScreen() {
  const { token, user, logout } = useAuth();
  const insets = useSafeAreaInsets();
  const [items, setItems] = useState<Appointment[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  // The clock the Join button follows: it switches on by itself when the room opens.
  const [now, setNow] = useState(() => Date.now());
  // The visit the patient asked to cancel, while the confirm sheet is up.
  const [cancelling, setCancelling] = useState<Appointment | null>(null);

  // The reschedule sheet: the visit being moved and that doctor's free times.
  const [moving, setMoving] = useState<Appointment | null>(null);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [slotsError, setSlotsError] = useState("");
  const [newSlot, setNewSlot] = useState<Slot | null>(null);
  const [moveError, setMoveError] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError("");
    try {
      const [list, allDoctors, sections] = await Promise.all([
        api.appointments(token),
        api.doctors(),
        api.departments(),
      ]);
      setItems(list);
      setDoctors(allDoctors);
      setDepartments(sections);
    } catch (e) {
      setError(errorText(e, "Could not load your appointments."));
    } finally {
      setLoading(false);
    }
  }, [token]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const doctorName = useCallback(
    (id: string) => doctors.find((d) => d.id === id)?.name ?? "Your doctor",
    [doctors]
  );

  const sectionName = useCallback(
    (id?: string | null) => {
      if (!id) return null;
      const section = departments.find((d) => d.id === id);
      return section ? section.shortName || section.name : null;
    },
    [departments]
  );

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(timer);
  }, []);

  const { upcoming, past } = useMemo(() => split(items, now), [items, now]);
  // A cancelled visit is never "upcoming", even when its date is ahead, so it
  // sits here; the heading says so, and its card shows the Cancelled pill.
  const pastHeading = past.some((a) => a.status === "cancelled")
    ? "Past and cancelled"
    : "Past";
  // The admin has no visits of their own: the Clinic summary replaces the list.
  const isAdmin = user?.role === "ADMIN";

  async function cancel(a: Appointment) {
    if (!token) return;
    setBusyId(a.id);
    setError("");
    try {
      await api.cancelAppointment(token, a.id);
      await load();
    } catch (e) {
      setError(errorText(e, "The visit could not be cancelled."));
    } finally {
      setBusyId(null);
    }
  }

  function confirmCancel() {
    const a = cancelling;
    setCancelling(null);
    if (a) cancel(a);
  }

  const loadMoveSlots = useCallback(async (doctorId: string) => {
    setSlotsLoading(true);
    setSlotsError("");
    try {
      setSlots(await api.slots(doctorId));
    } catch (e) {
      setSlotsError(errorText(e, "Could not load the open times."));
    } finally {
      setSlotsLoading(false);
    }
  }, []);

  function openReschedule(a: Appointment) {
    setMoving(a);
    setNewSlot(null);
    setMoveError("");
    setSlots([]);
    loadMoveSlots(a.doctorId);
  }

  function closeReschedule() {
    setMoving(null);
    setNewSlot(null);
    setMoveError("");
    setSlots([]);
  }

  async function saveReschedule() {
    if (!token || !moving || !newSlot) return;
    setSaving(true);
    setMoveError("");
    try {
      await api.rescheduleAppointment(token, moving.id, newSlot.id);
      closeReschedule();
      await load();
    } catch (e) {
      if (isConflict(e)) {
        setNewSlot(null);
        setMoveError("That time was just taken. Please pick another.");
        await loadMoveSlots(moving.doctorId);
      } else {
        setMoveError(errorText(e, "The visit could not be moved."));
      }
    } finally {
      setSaving(false);
    }
  }

  function describeWhen(a: Appointment): string {
    if (!a.slot) return "a time to be confirmed";
    return `${formatLongDate(a.slot.date)} at ${formatTimeLabel(a.slot.time)}`;
  }

  if (!token) {
    return (
      <View style={styles.center}>
        <EmptyState
          icon="calendar-outline"
          title="Your appointments"
          message="Sign in to review upcoming and past visits."
          action={{ label: "Sign in", onPress: () => router.push("/login") }}
          style={styles.centerCard}
        />
      </View>
    );
  }

  function renderCard(a: Appointment) {
    const upcomingCard = isUpcoming(a);
    const video = a.mode === "video";
    const join = video && isCurrent(a, now) ? joinState(a, now) : null;
    const section = sectionName(a.departmentId);
    const busy = busyId === a.id;
    return (
      <VisitCard
        key={a.id}
        title={doctorName(a.doctorId)}
        mode={a.mode}
        when={describeWhen(a)}
        status={a.status}
      >
        {section ? <Text style={visitText.meta}>{section}</Text> : null}
        {a.reason ? <Text style={visitText.meta}>{a.reason}</Text> : null}

        {join === "early" || join === "open" ? (
          <Button
            label="Join consultation"
            icon="videocam-outline"
            detail={
              join === "open"
                ? "Open now"
                : a.videoOpensAt
                  ? `Opens at ${formatClinicTime(a.videoOpensAt)}`
                  : "Opens before the visit"
            }
            disabled={join === "early"}
            onPress={() => router.push(`/consult/${a.id}`)}
            style={styles.join}
          />
        ) : null}

        {upcomingCard ? (
          <View style={styles.actions}>
            <Button
              label="Reschedule"
              variant="secondary"
              onPress={() => openReschedule(a)}
              disabled={busy}
              style={styles.action}
            />
            <Button
              label={busy ? "Cancelling..." : "Cancel"}
              variant="dangerOutline"
              onPress={() => setCancelling(a)}
              disabled={busy}
              style={styles.action}
            />
          </View>
        ) : null}
      </VisitCard>
    );
  }

  return (
    <>
      <ScrollView
        contentContainerStyle={styles.page}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={load} colors={[colors.tealDark]} />}
      >
        <Text style={styles.hello} accessibilityRole="header">
          Hi, {user?.name?.split(" ")[0]}
        </Text>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {loading && items.length === 0 && <ActivityIndicator color={colors.tealDark} />}

        {isAdmin ? <ClinicSummary items={items} now={now} /> : null}

        {!isAdmin && items.length === 0 && !loading ? (
          <EmptyState
            icon="calendar-outline"
            title="No appointments yet"
            message="When you book a visit with one of our doctors, it shows here."
            action={{ label: "Find a doctor", onPress: () => router.push("/doctors") }}
          />
        ) : null}

        {!isAdmin && upcoming.length > 0 ? (
          <>
            <Overline>Upcoming</Overline>
            {upcoming.map(renderCard)}
          </>
        ) : null}

        {/* Only past or cancelled visits: say so, and offer the next booking above them. */}
        {!isAdmin && upcoming.length === 0 && past.length > 0 ? (
          <>
            <Overline>Upcoming</Overline>
            <EmptyState
              icon="calendar-outline"
              title="No upcoming visits"
              action={{ label: "Book a visit", onPress: () => router.push("/book") }}
              style={styles.noneUpcoming}
            />
          </>
        ) : null}

        {!isAdmin && past.length > 0 ? (
          <>
            <Overline>{pastHeading}</Overline>
            {past.map(renderCard)}
          </>
        ) : null}

        <Button label="Sign out" variant="dangerOutline" onPress={logout} style={styles.signOut} />
      </ScrollView>

      <ConfirmSheet
        visible={!!cancelling}
        icon="alert-circle-outline"
        tone="danger"
        title="Cancel this visit?"
        message={
          cancelling
            ? `${doctorName(cancelling.doctorId)} on ${describeWhen(cancelling)}. This cannot be undone.`
            : undefined
        }
        actions={[
          { label: "Cancel visit", variant: "danger", onPress: confirmCancel },
          { label: "Keep it", variant: "secondary", onPress: () => setCancelling(null) },
        ]}
        onClose={() => setCancelling(null)}
      />

      <Modal
        visible={!!moving}
        animationType="slide"
        transparent
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={closeReschedule}
      >
        <View style={styles.sheetBackdrop}>
          <View style={[styles.sheet, { paddingBottom: 20 + insets.bottom }]}>
            <View style={styles.sheetHead}>
              <Text style={styles.sheetTitle} accessibilityRole="header">
                Move your visit
              </Text>
              <Pressable
                onPress={closeReschedule}
                style={styles.close}
                accessibilityRole="button"
                accessibilityLabel="Close"
              >
                <Ionicons name="close" size={24} color={colors.navy} />
              </Pressable>
            </View>
            {moving ? (
              <Text style={styles.sheetLead}>
                {doctorName(moving.doctorId)}, now {describeWhen(moving)}. Pick a new
                free time.
              </Text>
            ) : null}
            <ScrollView
              style={styles.sheetBody}
              contentContainerStyle={styles.sheetBodyContent}
              keyboardShouldPersistTaps="handled"
            >
              <SlotPicker
                slots={slots}
                loading={slotsLoading}
                error={slotsError}
                selectedSlotId={newSlot?.id ?? null}
                onSelect={setNewSlot}
                onRetry={() => moving && loadMoveSlots(moving.doctorId)}
                emptyText="This doctor has no other open times right now."
              />
              {moveError ? <Text style={styles.error}>{moveError}</Text> : null}
              {newSlot ? (
                <Text style={styles.chosen}>
                  New time: {formatDayLabel(newSlot.date)} at{" "}
                  {formatTimeLabel(newSlot.time)}
                </Text>
              ) : null}
            </ScrollView>
            <Button
              label="Move visit"
              onPress={saveReschedule}
              disabled={!newSlot}
              loading={saving}
            />
            {!newSlot && !slotsLoading && slots.length > 0 ? (
              <Text style={styles.sheetHint}>Pick a time to continue.</Text>
            ) : null}
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, paddingBottom: 40 },
  center: { flex: 1, justifyContent: "center", padding: 20 },
  centerCard: { alignSelf: "stretch" },
  hello: { fontSize: 20, fontWeight: "800", color: colors.navy, marginBottom: 12 },
  join: { marginTop: 12 },
  actions: { flexDirection: "row", gap: 10, marginTop: 12 },
  action: { flex: 1 },
  signOut: { marginTop: 20 },
  noneUpcoming: { marginBottom: 12 },
  error: { color: colors.danger, marginBottom: 8, marginTop: 8 },
  chosen: { marginTop: 14, color: colors.navy, fontWeight: "700", fontSize: 15 },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0, 20, 45, 0.55)",
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 20,
    paddingTop: 12,
    maxHeight: "88%",
  },
  sheetHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  sheetTitle: { fontSize: 20, fontWeight: "800", color: colors.navy },
  close: {
    width: 48,
    height: 48,
    marginRight: -12,
    alignItems: "center",
    justifyContent: "center",
  },
  sheetLead: { color: colors.body, lineHeight: 22, fontSize: 15 },
  // Full width, so the day strip can scroll to the sheet's edges.
  sheetBody: { marginTop: 14, marginBottom: 12, marginHorizontal: -20 },
  sheetBodyContent: { paddingHorizontal: 20 },
  sheetHint: { marginTop: 8, color: colors.body, textAlign: "center", fontSize: 14 },
});
