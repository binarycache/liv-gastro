import { useCallback, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  ActivityIndicator,
  RefreshControl,
} from "react-native";
import { useFocusEffect, router } from "expo-router";
import { api, colors, Appointment } from "../../src/lib/api";
import { useAuth } from "../../src/lib/auth";

export default function AppointmentsScreen() {
  const { token, user, logout } = useAuth();
  const [items, setItems] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError("");
    try {
      setItems(await api.appointments(token));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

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

  return (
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
      ) : (
        items.map((a) => (
          <View key={a.id} style={styles.card}>
            <Text style={styles.cardTitle}>{a.patientName}</Text>
            <Text style={styles.meta}>{a.reason || "Consultation"}</Text>
            <Text style={styles.badge}>{a.status}</Text>
          </View>
        ))
      )}
    </ScrollView>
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
  cardTitle: { fontWeight: "800", color: colors.navy },
  meta: { marginTop: 4, color: colors.body },
  badge: {
    marginTop: 10,
    alignSelf: "flex-start",
    backgroundColor: "#d5f7f1",
    color: "#1a7670",
    overflow: "hidden",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    fontWeight: "700",
    fontSize: 12,
    textTransform: "capitalize",
  },
  btn: {
    backgroundColor: colors.teal,
    borderRadius: 12,
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  btnText: { color: "#fff", fontWeight: "700" },
  error: { color: "#b91c1c", marginBottom: 8 },
});
