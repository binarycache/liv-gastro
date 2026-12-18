import { useCallback, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  ActivityIndicator,
} from "react-native";
import { Link, router, useFocusEffect, type Href } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { api, Appointment, colors, Department } from "../../src/lib/api";
import { useAuth } from "../../src/lib/auth";

type IconName = keyof typeof Ionicons.glyphMap;

/** How each section reads on Home: its icon and the tab it opens. */
const SECTION_LOOK: Record<string, { icon: IconName; route: Href }> = {
  diabetes: { icon: "water-outline", route: "/diabetes" },
  "gastro-liver": { icon: "fitness-outline", route: "/gastro-liver" },
  "general-physician": { icon: "medkit-outline", route: "/general-physician" },
};

/** The next visit that has not happened yet, or null. */
function nextVisit(items: Appointment[]): Appointment | null {
  const live = items.filter((a) => a.status === "pending" || a.status === "confirmed");
  return live.length > 0 ? live[0] : null;
}

export default function HomeScreen() {
  const { user, token } = useAuth();
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [visit, setVisit] = useState<Appointment | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    setError("");
    api
      .departments()
      .then(setDepartments)
      .catch((e) => setError(e instanceof Error ? e.message : "Could not load the sections."))
      .finally(() => setLoading(false));
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
      if (!token) {
        setVisit(null);
        return;
      }
      let live = true;
      api
        .appointments(token)
        .then((items) => {
          if (live) setVisit(nextVisit(items));
        })
        .catch(() => {
          if (live) setVisit(null);
        });
      return () => {
        live = false;
      };
    }, [load, token])
  );

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <View style={styles.hero}>
        <Text style={styles.brand}>LivGastro</Text>
        <Text style={styles.headline}>Book an appointment with our doctors</Text>
        <Text style={styles.sub}>
          Liver, gastro, diabetes, and physician care in Lucknow.
        </Text>
        {user ? (
          <Text style={styles.welcome}>Signed in as {user.name}</Text>
        ) : (
          <Pressable style={styles.secondaryBtn} onPress={() => router.push("/login")}>
            <Text style={styles.secondaryBtnText}>Sign in</Text>
          </Pressable>
        )}
      </View>

      {visit ? (
        <View style={styles.visitCard}>
          <Text style={styles.visitLabel}>Your next visit</Text>
          <Text style={styles.visitTitle}>{visit.reason || "Consultation"}</Text>
          {visit.slot ? (
            <Text style={styles.visitMeta}>
              {visit.slot.date} at {visit.slot.time}
            </Text>
          ) : null}
          <Pressable style={styles.visitBtn} onPress={() => router.push("/appointments")}>
            <Text style={styles.visitBtnText}>See all appointments</Text>
          </Pressable>
        </View>
      ) : null}

      <Text style={styles.section}>Our sections</Text>
      {loading && <ActivityIndicator color={colors.teal} />}
      {error ? (
        <View style={styles.errorBox}>
          <Text style={styles.error}>{error}</Text>
          <Pressable style={styles.retryBtn} onPress={load}>
            <Text style={styles.retryText}>Try again</Text>
          </Pressable>
        </View>
      ) : null}
      {departments.map((d) => {
        const look = SECTION_LOOK[d.id] ?? {
          icon: "medical-outline" as IconName,
          route: "/" as Href,
        };
        return (
          <Pressable
            key={d.id}
            style={styles.sectionCard}
            onPress={() => router.push(look.route)}
          >
            <View style={styles.sectionIcon}>
              <Ionicons name={look.icon} size={26} color={colors.teal} />
            </View>
            <View style={styles.sectionBody}>
              <Text style={styles.sectionName}>{d.name}</Text>
              <Text style={styles.sectionTagline}>{d.tagline}</Text>
              <Text style={styles.sectionDoctors}>
                {d.doctors.length === 1
                  ? d.doctors[0].name
                  : d.doctors.length + " doctors"}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color="#94a3b8" />
          </Pressable>
        );
      })}

      <Link href="/plans" asChild>
        <Pressable style={styles.plansCta}>
          <Text style={styles.plansCtaText}>View health plans</Text>
        </Pressable>
      </Link>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { paddingBottom: 32 },
  hero: {
    backgroundColor: colors.navy,
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 28,
  },
  brand: { color: "#fff", fontSize: 22, fontWeight: "800" },
  headline: {
    color: "#fff",
    fontSize: 26,
    fontWeight: "800",
    marginTop: 14,
    lineHeight: 32,
  },
  sub: { color: "rgba(255,255,255,0.85)", marginTop: 10, fontSize: 15, lineHeight: 22 },
  welcome: { color: colors.teal, marginTop: 14, fontWeight: "600" },
  secondaryBtn: {
    marginTop: 16,
    alignSelf: "flex-start",
    backgroundColor: "rgba(255,255,255,0.12)",
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
  },
  secondaryBtnText: { color: "#fff", fontWeight: "700" },
  visitCard: {
    marginHorizontal: 20,
    marginTop: 18,
    backgroundColor: "#fff",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    padding: 16,
  },
  visitLabel: {
    color: colors.teal,
    fontWeight: "800",
    fontSize: 12,
    textTransform: "uppercase",
    letterSpacing: 0.6,
  },
  visitTitle: { marginTop: 6, fontSize: 16, fontWeight: "800", color: colors.navy },
  visitMeta: { marginTop: 4, color: colors.body },
  visitBtn: {
    marginTop: 12,
    alignSelf: "flex-start",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#cbd5e1",
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  visitBtnText: { color: colors.navy, fontWeight: "700" },
  section: {
    marginTop: 22,
    marginHorizontal: 20,
    marginBottom: 12,
    fontSize: 18,
    fontWeight: "800",
    color: colors.navy,
  },
  sectionCard: {
    marginHorizontal: 20,
    marginBottom: 12,
    backgroundColor: "#fff",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  sectionIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "#e8faf7",
    alignItems: "center",
    justifyContent: "center",
  },
  sectionBody: { flex: 1 },
  sectionName: { fontSize: 16, fontWeight: "800", color: colors.navy },
  sectionTagline: { marginTop: 4, color: colors.body, fontSize: 13, lineHeight: 18 },
  sectionDoctors: { marginTop: 6, color: colors.teal, fontWeight: "700", fontSize: 13 },
  plansCta: {
    marginHorizontal: 20,
    marginTop: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#cbd5e1",
    backgroundColor: "#fff",
    paddingVertical: 14,
    alignItems: "center",
  },
  plansCtaText: { color: colors.navy, fontWeight: "700" },
  errorBox: { marginHorizontal: 20, alignItems: "center", gap: 10 },
  error: { color: "#b91c1c", textAlign: "center" },
  retryBtn: {
    backgroundColor: colors.teal,
    borderRadius: 12,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  retryText: { color: "#fff", fontWeight: "700" },
});
