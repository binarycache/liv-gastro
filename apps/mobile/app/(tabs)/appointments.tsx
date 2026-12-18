import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, router } from "expo-router";
import {
  api,
  Appointment,
  colors,
  Department,
  Doctor,
  Slot,
  errorText,
  isConflict,
} from "../../src/lib/api";
import { useAuth } from "../../src/lib/auth";
import { SlotPicker } from "../../src/components/SlotPicker";
import {
  formatClinicTime,
  formatDayLabel,
  formatLongDate,
  formatTimeLabel,
  isSlotPast,
  slotStartMs,
  videoEndsMs,
} from "../../src/lib/slot-format";

/** The statuses a visit can still be changed from. */
const LIVE = ["pending", "confirmed"];

/** "Pending", "Confirmed", "Cancelled", "Completed", "No show". */
function statusLabel(status: string): string {
  if (status === "no-show") return "No show";
  if (!status) return "Pending";
  return status.charAt(0).toUpperCase() + status.slice(1);
}

/** A live visit whose time has not passed yet: it can still be moved or cancelled. */
function isUpcoming(a: Appointment): boolean {
  if (!LIVE.includes(a.status)) return false;
  if (!a.slot) return true;
  return !isSlotPast(a.slot.date, a.slot.time);
}

/**
 * A live visit that still belongs under Upcoming. An online consultation stays
 * there until its room closes, because the patient can join after it starts.
 */
function isCurrent(a: Appointment, now: number): boolean {
  if (!LIVE.includes(a.status)) return false;
  if (!a.slot) return true;
  if (a.mode === "video") return now <= videoEndsMs(a.slot.date, a.slot.time);
  return !isSlotPast(a.slot.date, a.slot.time, now);
}

/** Where the Join consultation button stands for a visit right now. */
function joinState(a: Appointment, now: number): "early" | "open" | "ended" {
  if (!a.slot) return "early";
  if (now > videoEndsMs(a.slot.date, a.slot.time)) return "ended";
  const opensAt = a.videoOpensAt ? Date.parse(a.videoOpensAt) : slotStartMs(a.slot.date, a.slot.time);
  if (Number.isNaN(opensAt) || now < opensAt) return "early";
  return "open";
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
  const [items, setItems] = useState<Appointment[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  // The clock the Join button follows: it switches on by itself when the room opens.
  const [now, setNow] = useState(() => Date.now());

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
      return departments.find((d) => d.id === id)?.name ?? null;
    },
    [departments]
  );

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(timer);
  }, []);

  const { upcoming, past } = useMemo(() => split(items, now), [items, now]);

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

  function askCancel(a: Appointment) {
    Alert.alert(
      "Cancel this visit?",
      `${doctorName(a.doctorId)} on ${describeWhen(a)}. This cannot be undone.`,
      [
        { text: "Keep it", style: "cancel" },
        { text: "Cancel visit", style: "destructive", onPress: () => cancel(a) },
      ]
    );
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
        <Text style={styles.title}>Your appointments</Text>
        <Text style={styles.lead}>Sign in to review upcoming and past visits.</Text>
        <Pressable style={styles.btn} onPress={() => router.push("/login")}>
          <Text style={styles.btnText}>Sign in</Text>
        </Pressable>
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
      <View key={a.id} style={styles.card}>
        <View style={styles.cardHead}>
          <Text style={styles.cardTitle}>{doctorName(a.doctorId)}</Text>
          <View style={[styles.badge, video ? styles.badgeVideo : styles.badgeClinic]}>
            <Text style={[styles.badgeText, video ? styles.badgeTextVideo : styles.badgeTextClinic]}>
              {video ? "Online consultation" : "Clinic"}
            </Text>
          </View>
        </View>
        {section ? <Text style={styles.meta}>{section}</Text> : null}
        <Text style={styles.when}>{describeWhen(a)}</Text>
        {a.reason ? <Text style={styles.meta}>{a.reason}</Text> : null}
        <View style={styles.statusRow}>
          <View style={[styles.badge, styles.badgeStatus]}>
            <Text style={[styles.badgeText, styles.badgeTextStatus]}>
              {statusLabel(a.status)}
            </Text>
          </View>
        </View>

        {join === "early" || join === "open" ? (
          <Pressable
            style={[styles.joinBtn, join === "early" && styles.btnDisabled]}
            disabled={join === "early"}
            onPress={() => router.push(`/consult/${a.id}`)}
          >
            <Ionicons name="videocam-outline" size={16} color="#fff" />
            <View>
              <Text style={styles.joinText}>Join consultation</Text>
              <Text style={styles.joinHint}>
                {join === "open"
                  ? "Open now"
                  : a.videoOpensAt
                    ? `Opens at ${formatClinicTime(a.videoOpensAt)}`
                    : "Opens before the visit"}
              </Text>
            </View>
          </Pressable>
        ) : null}

        {upcomingCard ? (
          <View style={styles.actions}>
            <Pressable
              style={[styles.actionBtn, busy && styles.btnDisabled]}
              onPress={() => openReschedule(a)}
              disabled={busy}
            >
              <Text style={styles.actionText}>Reschedule</Text>
            </Pressable>
            <Pressable
              style={[styles.actionBtn, styles.actionDanger, busy && styles.btnDisabled]}
              onPress={() => askCancel(a)}
              disabled={busy}
            >
              <Text style={[styles.actionText, styles.actionDangerText]}>
                {busy ? "Cancelling..." : "Cancel"}
              </Text>
            </Pressable>
          </View>
        ) : null}
      </View>
    );
  }

  return (
    <>
      <ScrollView
        contentContainerStyle={styles.page}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}
      >
        <View style={styles.headerRow}>
          <Text style={styles.hello}>Hi, {user?.name?.split(" ")[0]}</Text>
          <Pressable onPress={logout}>
            <Text style={styles.logout}>Log out</Text>
          </Pressable>
        </View>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {loading && items.length === 0 && <ActivityIndicator color={colors.teal} />}

        {items.length === 0 && !loading ? (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>No appointments yet</Text>
            <Pressable style={styles.btn} onPress={() => router.push("/doctors")}>
              <Text style={styles.btnText}>Find a doctor</Text>
            </Pressable>
          </View>
        ) : null}

        {upcoming.length > 0 ? (
          <>
            <Text style={styles.groupTitle}>Upcoming</Text>
            {upcoming.map(renderCard)}
          </>
        ) : null}

        {past.length > 0 ? (
          <>
            <Text style={styles.groupTitle}>Past</Text>
            {past.map(renderCard)}
          </>
        ) : null}
      </ScrollView>

      <Modal
        visible={!!moving}
        animationType="slide"
        transparent
        onRequestClose={closeReschedule}
      >
        <View style={styles.sheetBackdrop}>
          <View style={styles.sheet}>
            <View style={styles.sheetHead}>
              <Text style={styles.sheetTitle}>Move your visit</Text>
              <Pressable onPress={closeReschedule} hitSlop={10}>
                <Ionicons name="close" size={22} color={colors.navy} />
              </Pressable>
            </View>
            {moving ? (
              <Text style={styles.sheetLead}>
                {doctorName(moving.doctorId)}, now {describeWhen(moving)}. Pick a new
                free time.
              </Text>
            ) : null}
            <ScrollView style={styles.sheetBody} keyboardShouldPersistTaps="handled">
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
            <Pressable
              style={[styles.btn, (!newSlot || saving) && styles.btnDisabled]}
              onPress={saveReschedule}
              disabled={!newSlot || saving}
            >
              {saving ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.btnText}>Move visit</Text>
              )}
            </Pressable>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, paddingBottom: 40 },
  center: { flex: 1, justifyContent: "center", padding: 24, alignItems: "center" },
  title: { fontSize: 22, fontWeight: "800", color: colors.navy },
  lead: { marginTop: 8, color: colors.body, textAlign: "center" },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },
  hello: { fontSize: 18, fontWeight: "800", color: colors.navy },
  logout: { color: colors.body, fontWeight: "600" },
  groupTitle: {
    marginTop: 6,
    marginBottom: 10,
    fontSize: 13,
    fontWeight: "800",
    letterSpacing: 0.6,
    textTransform: "uppercase",
    color: colors.teal,
  },
  empty: {
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 24,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  emptyTitle: { fontWeight: "700", color: colors.navy, marginBottom: 14 },
  card: {
    backgroundColor: "#fff",
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  cardHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  cardTitle: { flex: 1, fontWeight: "800", color: colors.navy, fontSize: 15 },
  meta: { marginTop: 4, color: colors.body, fontSize: 13 },
  when: { marginTop: 6, color: colors.navy, fontWeight: "700" },
  statusRow: { flexDirection: "row", marginTop: 10 },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  badgeClinic: { backgroundColor: "#e8f0fb" },
  badgeVideo: { backgroundColor: "#ede7fb" },
  badgeStatus: { backgroundColor: "#d5f7f1" },
  badgeText: { fontWeight: "700", fontSize: 12 },
  badgeTextClinic: { color: "#2a5a94" },
  badgeTextVideo: { color: "#5b3fa8" },
  badgeTextStatus: { color: "#1a7670", textTransform: "capitalize" },
  joinBtn: {
    marginTop: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: colors.blue,
    borderRadius: 10,
    paddingVertical: 11,
  },
  joinText: { color: "#fff", fontWeight: "700", fontSize: 13 },
  joinHint: { color: "rgba(255,255,255,0.85)", fontSize: 11, marginTop: 1 },
  actions: { flexDirection: "row", gap: 10, marginTop: 12 },
  actionBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 10,
    paddingVertical: 11,
    alignItems: "center",
  },
  actionDanger: { borderColor: "#fca5a5" },
  actionText: { color: colors.navy, fontWeight: "700" },
  actionDangerText: { color: "#b91c1c" },
  btn: {
    backgroundColor: colors.teal,
    borderRadius: 12,
    paddingHorizontal: 18,
    paddingVertical: 12,
    alignItems: "center",
  },
  btnDisabled: { opacity: 0.5 },
  btnText: { color: "#fff", fontWeight: "700" },
  error: { color: "#b91c1c", marginBottom: 8, marginTop: 8 },
  chosen: { marginTop: 12, color: colors.navy, fontWeight: "700" },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,44,93,0.35)",
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: colors.bg,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    maxHeight: "85%",
  },
  sheetHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  sheetTitle: { fontSize: 18, fontWeight: "800", color: colors.navy },
  sheetLead: { marginTop: 8, color: colors.body, lineHeight: 20 },
  sheetBody: { marginTop: 14, marginBottom: 8 },
});
