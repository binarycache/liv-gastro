import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { router, useFocusEffect } from "expo-router";
import { api, Appointment, DoctorAction, errorText } from "../../src/lib/api";
import { useAuth } from "../../src/lib/auth";
import { colors } from "../../src/lib/theme";
import { ConfirmSheet } from "../../src/components/ConfirmSheet";
import { VisitCard, visitText } from "../../src/components/VisitCard";
import { Button, EmptyState, Overline, Text } from "../../src/components/ui";
import {
  clinicDate,
  closeOpensMs,
  formatClinicTime,
  formatDayHeading,
  formatTimeLabel,
} from "../../src/lib/slot-format";
import { LIVE, isCurrent, joinState } from "../../src/lib/visits";

type Group = { key: string; title: string; visits: Appointment[] };

const byTime = (a: Appointment, b: Appointment) =>
  (a.slot?.date ?? "").localeCompare(b.slot?.date ?? "") ||
  (a.slot?.time ?? "").localeCompare(b.slot?.time ?? "");

/**
 * The doctor's list: visits from earlier days that nobody has closed yet come
 * first (they still need Mark done or No-show), then today and the coming days,
 * one group per day, earliest first. Finished visits of past days are left out.
 */
function groupVisits(items: Appointment[], today: string): Group[] {
  const sorted = [...items].filter((a) => a.slot).sort(byTime);
  const groups: Group[] = [];

  const open = sorted.filter((a) => a.slot!.date < today && LIVE.includes(a.status));
  if (open.length > 0) {
    groups.push({ key: "earlier", title: "Earlier, still open", visits: open });
  }

  for (const visit of sorted) {
    const date = visit.slot!.date;
    if (date < today) continue;
    const last = groups[groups.length - 1];
    if (last && last.key === date) {
      last.visits.push(visit);
    } else {
      groups.push({ key: date, title: formatDayHeading(date, today), visits: [visit] });
    }
  }
  return groups;
}

/** A cancel or a no-show waiting for the doctor to confirm it. */
type Pending = { visit: Appointment; action: "cancel" | "no-show" };

export default function TodayScreen() {
  const { token } = useAuth();
  const [items, setItems] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  // The clock the buttons follow: Mark done and Join switch on by themselves.
  const [now, setNow] = useState(() => Date.now());

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError("");
    try {
      setItems(await api.appointments(token));
      setLoaded(true);
    } catch (e) {
      setError(errorText(e, "Could not load your visits."));
    } finally {
      setLoading(false);
    }
  }, [token]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(timer);
  }, []);

  const today = clinicDate(now);
  const groups = useMemo(() => groupVisits(items, today), [items, today]);
  const todayCount = items.filter(
    (a) => a.slot?.date === today && a.status !== "cancelled"
  ).length;

  async function act(a: Appointment, action: DoctorAction) {
    if (!token) return;
    setBusyId(a.id);
    setError("");
    try {
      await api.doctorAction(token, a.id, action);
      await load();
    } catch (e) {
      setError(errorText(e, "The visit could not be changed."));
    } finally {
      setBusyId(null);
    }
  }

  function confirmPending() {
    const p = pending;
    setPending(null);
    if (p) act(p.visit, p.action);
  }

  function renderCard(a: Appointment) {
    const video = a.mode === "video";
    const live = LIVE.includes(a.status);
    const busy = busyId === a.id;
    const join = video && isCurrent(a, now) ? joinState(a, now) : null;
    const closeMs = a.slot ? closeOpensMs(a.slot.date, a.slot.time) : 0;
    const canClose = now >= closeMs;
    return (
      <VisitCard
        key={a.id}
        title={a.patientName}
        mode={a.mode}
        when={a.slot ? formatTimeLabel(a.slot.time) : "Time to be confirmed"}
        status={a.status}
      >
        {a.patientPhone ? (
          <Pressable
            style={styles.phoneRow}
            onPress={() => Linking.openURL(`tel:${encodeURIComponent(a.patientPhone ?? "")}`).catch(() => {})}
            accessibilityRole="link"
            accessibilityLabel={`Call ${a.patientName}`}
          >
            <Ionicons name="call-outline" size={18} color={colors.link} />
            <Text style={styles.phone}>{a.patientPhone}</Text>
          </Pressable>
        ) : null}
        {a.reason ? <Text style={visitText.meta}>{a.reason}</Text> : null}

        {live && (join === "early" || join === "open") ? (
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

        {live ? (
          <>
            <View style={styles.actions}>
              <Button
                label="Mark done"
                disabled={busy || !canClose}
                onPress={() => act(a, "complete")}
                style={styles.action}
              />
              <Button
                label="No-show"
                variant="secondary"
                disabled={busy || !canClose}
                onPress={() => setPending({ visit: a, action: "no-show" })}
                style={styles.action}
              />
              <Button
                label="Cancel"
                variant="dangerOutline"
                disabled={busy}
                onPress={() => setPending({ visit: a, action: "cancel" })}
                style={styles.action}
              />
            </View>
            {!canClose ? (
              <Text style={visitText.hint}>
                Mark done and No-show open at {formatClinicTime(new Date(closeMs).toISOString())}, 15 minutes before the visit.
              </Text>
            ) : null}
          </>
        ) : null}
      </VisitCard>
    );
  }

  const cancelAsk = pending?.action === "cancel";

  return (
    <>
      <ScrollView
        contentContainerStyle={styles.page}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={load} colors={[colors.tealDark]} />}
      >
        <Text style={styles.summary} accessibilityRole="header">
          {todayCount === 0
            ? "No visits today"
            : todayCount === 1
              ? "1 visit today"
              : `${todayCount} visits today`}
        </Text>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {loading && !loaded ? <ActivityIndicator color={colors.tealDark} /> : null}

        {loaded && groups.length === 0 ? (
          <EmptyState
            icon="calendar-clear-outline"
            title="No visits booked"
            message="Add times in the Schedule tab so patients can book you."
          />
        ) : null}

        {groups.map((g) => (
          <View key={g.key}>
            <Overline>
              {g.title} ({g.visits.length})
            </Overline>
            {g.visits.map(renderCard)}
          </View>
        ))}
      </ScrollView>

      <ConfirmSheet
        visible={!!pending}
        icon="alert-circle-outline"
        tone="danger"
        title={cancelAsk ? "Cancel this visit?" : "Mark as no-show?"}
        message={
          pending
            ? `${pending.visit.patientName} at ${
                pending.visit.slot ? formatTimeLabel(pending.visit.slot.time) : "the booked time"
              }. This cannot be undone.`
            : undefined
        }
        actions={[
          { label: cancelAsk ? "Cancel visit" : "Mark no-show", variant: "danger", onPress: confirmPending },
          { label: "Keep it", variant: "secondary", onPress: () => setPending(null) },
        ]}
        onClose={() => setPending(null)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, paddingBottom: 40 },
  summary: { fontSize: 20, fontWeight: "800", color: colors.navy, marginBottom: 8 },
  phoneRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 4,
    minHeight: 48,
    alignSelf: "flex-start",
  },
  phone: { color: colors.link, fontWeight: "700", fontSize: 15, textDecorationLine: "underline" },
  join: { marginTop: 12 },
  actions: { flexDirection: "row", gap: 8, marginTop: 12 },
  action: { flex: 1, paddingHorizontal: 6 },
  error: { color: colors.danger, marginBottom: 8 },
});
