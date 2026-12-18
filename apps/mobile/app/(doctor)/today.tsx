import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { router, useFocusEffect } from "expo-router";
import { api, Appointment, DoctorAction, colors, errorText } from "../../src/lib/api";
import { useAuth } from "../../src/lib/auth";
import {
  clinicDate,
  closeOpensMs,
  formatClinicTime,
  formatDayHeading,
  formatTimeLabel,
} from "../../src/lib/slot-format";
import { LIVE, isCurrent, joinState, statusLabel } from "../../src/lib/visits";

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

export default function TodayScreen() {
  const { token } = useAuth();
  const [items, setItems] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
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

  function confirmAct(a: Appointment, action: "cancel" | "no-show") {
    const cancel = action === "cancel";
    Alert.alert(
      cancel ? "Cancel this visit?" : "Mark as no-show?",
      `${a.patientName} at ${a.slot ? formatTimeLabel(a.slot.time) : "the booked time"}. This cannot be undone.`,
      [
        { text: "Keep it", style: "cancel" },
        {
          text: cancel ? "Cancel visit" : "Mark no-show",
          style: "destructive",
          onPress: () => act(a, action),
        },
      ]
    );
  }

  function renderCard(a: Appointment) {
    const video = a.mode === "video";
    const live = LIVE.includes(a.status);
    const busy = busyId === a.id;
    const join = video && isCurrent(a, now) ? joinState(a, now) : null;
    const closeMs = a.slot ? closeOpensMs(a.slot.date, a.slot.time) : 0;
    const canClose = now >= closeMs;
    return (
      <View key={a.id} style={styles.card}>
        <View style={styles.cardHead}>
          <Text style={styles.cardTitle}>{a.patientName}</Text>
          <View style={[styles.badge, video ? styles.badgeVideo : styles.badgeClinic]}>
            <Text style={[styles.badgeText, video ? styles.badgeTextVideo : styles.badgeTextClinic]}>
              {video ? "Online consultation" : "Clinic"}
            </Text>
          </View>
        </View>
        <View style={styles.whenRow}>
          <Text style={styles.when}>{a.slot ? formatTimeLabel(a.slot.time) : "Time to be confirmed"}</Text>
          <View style={[styles.badge, styles.badgeStatus, !live && styles.badgeDone]}>
            <Text style={[styles.badgeText, styles.badgeTextStatus, !live && styles.badgeTextDone]}>
              {statusLabel(a.status)}
            </Text>
          </View>
        </View>
        {a.patientPhone ? (
          <Pressable
            style={styles.phoneRow}
            onPress={() => Linking.openURL(`tel:${encodeURIComponent(a.patientPhone ?? "")}`).catch(() => {})}
            accessibilityRole="button"
            accessibilityLabel={`Call ${a.patientName}`}
          >
            <Ionicons name="call-outline" size={16} color={colors.blue} />
            <Text style={styles.phone}>{a.patientPhone}</Text>
          </Pressable>
        ) : null}
        {a.reason ? <Text style={styles.meta}>{a.reason}</Text> : null}

        {live && (join === "early" || join === "open") ? (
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

        {live ? (
          <>
            <View style={styles.actions}>
              <Pressable
                style={[styles.actionBtn, styles.actionPrimary, (busy || !canClose) && styles.btnDisabled]}
                disabled={busy || !canClose}
                onPress={() => act(a, "complete")}
              >
                <Text style={[styles.actionText, styles.actionPrimaryText]}>Mark done</Text>
              </Pressable>
              <Pressable
                style={[styles.actionBtn, (busy || !canClose) && styles.btnDisabled]}
                disabled={busy || !canClose}
                onPress={() => confirmAct(a, "no-show")}
              >
                <Text style={styles.actionText}>No-show</Text>
              </Pressable>
              <Pressable
                style={[styles.actionBtn, styles.actionDanger, busy && styles.btnDisabled]}
                disabled={busy}
                onPress={() => confirmAct(a, "cancel")}
              >
                <Text style={[styles.actionText, styles.actionDangerText]}>Cancel</Text>
              </Pressable>
            </View>
            {!canClose ? (
              <Text style={styles.hint}>
                Mark done and No-show open at {formatClinicTime(new Date(closeMs).toISOString())}, 15 minutes before the visit.
              </Text>
            ) : null}
          </>
        ) : null}
      </View>
    );
  }

  return (
    <ScrollView
      contentContainerStyle={styles.page}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}
    >
      <Text style={styles.summary}>
        {todayCount === 0
          ? "No visits today"
          : todayCount === 1
            ? "1 visit today"
            : `${todayCount} visits today`}
      </Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {loading && !loaded ? <ActivityIndicator color={colors.teal} /> : null}

      {loaded && groups.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>No visits booked</Text>
          <Text style={styles.emptyText}>Add times in the Schedule tab so patients can book you.</Text>
        </View>
      ) : null}

      {groups.map((g) => (
        <View key={g.key}>
          <Text style={styles.groupTitle}>
            {g.title} ({g.visits.length})
          </Text>
          {g.visits.map(renderCard)}
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, paddingBottom: 40 },
  summary: { fontSize: 18, fontWeight: "800", color: colors.navy, marginBottom: 12 },
  groupTitle: {
    marginTop: 8,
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
  emptyTitle: { fontWeight: "700", color: colors.navy, marginBottom: 6 },
  emptyText: { color: colors.body, textAlign: "center" },
  card: {
    backgroundColor: "#fff",
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  cardHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  cardTitle: { flex: 1, fontWeight: "800", color: colors.navy, fontSize: 15 },
  whenRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 8 },
  when: { color: colors.navy, fontWeight: "700" },
  phoneRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 8, alignSelf: "flex-start" },
  phone: { color: colors.blue, fontWeight: "700" },
  meta: { marginTop: 6, color: colors.body, fontSize: 13 },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  badgeClinic: { backgroundColor: "#e8f0fb" },
  badgeVideo: { backgroundColor: "#ede7fb" },
  badgeStatus: { backgroundColor: "#d5f7f1" },
  badgeDone: { backgroundColor: "#eef2f6" },
  badgeText: { fontWeight: "700", fontSize: 12 },
  badgeTextClinic: { color: "#2a5a94" },
  badgeTextVideo: { color: "#5b3fa8" },
  badgeTextStatus: { color: "#1a7670" },
  badgeTextDone: { color: "#64748b" },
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
  actions: { flexDirection: "row", gap: 8, marginTop: 12 },
  actionBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 10,
    paddingVertical: 11,
    alignItems: "center",
  },
  actionPrimary: { backgroundColor: colors.teal, borderColor: colors.teal },
  actionPrimaryText: { color: "#fff" },
  actionDanger: { borderColor: "#fca5a5" },
  actionText: { color: colors.navy, fontWeight: "700", fontSize: 13 },
  actionDangerText: { color: "#b91c1c" },
  btnDisabled: { opacity: 0.45 },
  hint: { marginTop: 8, color: colors.body, fontSize: 12 },
  error: { color: "#b91c1c", marginBottom: 8 },
});
