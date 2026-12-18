import { useCallback, useState } from "react";
import { View, StyleSheet, ScrollView, Pressable, ActivityIndicator } from "react-native";
import { router, useFocusEffect, type Href } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { api, Appointment, Department } from "../../src/lib/api";
import { useAuth } from "../../src/lib/auth";
import { colors } from "../../src/lib/theme";
import { formatLongDate, formatTimeLabel } from "../../src/lib/slot-format";
import { Button, Overline, Text, card, type IconName } from "../../src/components/ui";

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
        <Text style={styles.headline} accessibilityRole="header">
          Book an appointment with our doctors
        </Text>
        <Text style={styles.sub}>Liver, gastro, diabetes, and physician care in Lucknow.</Text>
        {user ? (
          <Text style={styles.welcome}>Signed in as {user.name}</Text>
        ) : (
          <Button label="Sign in" onPress={() => router.push("/login")} style={styles.heroBtn} />
        )}
      </View>

      {visit ? (
        <View style={styles.visitCard}>
          <Overline style={styles.visitLabel}>Your next visit</Overline>
          <Text style={styles.visitTitle}>{visit.reason || "Consultation"}</Text>
          {visit.slot ? (
            <Text style={styles.visitMeta}>
              {formatLongDate(visit.slot.date)} at {formatTimeLabel(visit.slot.time)}
            </Text>
          ) : null}
          <Button
            label="See all appointments"
            variant="secondary"
            onPress={() => router.push("/appointments")}
            style={styles.visitBtn}
          />
        </View>
      ) : null}

      <Text style={styles.section} accessibilityRole="header">
        Our sections
      </Text>
      {loading && <ActivityIndicator color={colors.tealDark} />}
      {error ? (
        <View style={styles.errorBox}>
          <Text style={styles.error}>{error}</Text>
          <Button label="Try again" onPress={load} />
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
            style={({ pressed }) => [styles.sectionCard, pressed && styles.pressed]}
            onPress={() => router.push(look.route)}
            accessibilityRole="button"
          >
            <View style={styles.sectionIcon}>
              <Ionicons name={look.icon} size={26} color={colors.tealDark} />
            </View>
            <View style={styles.sectionBody}>
              <Text style={styles.sectionName}>{d.shortName || d.name}</Text>
              <Text style={styles.sectionTagline}>{d.tagline}</Text>
              <Text style={styles.sectionDoctors}>
                {d.doctors.length === 1 ? d.doctors[0].name : d.doctors.length + " doctors"}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={colors.body} />
          </Pressable>
        );
      })}

      <Button
        label="View health plans"
        variant="secondary"
        onPress={() => router.push("/plans")}
        style={styles.plansCta}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { paddingBottom: 32 },
  hero: {
    backgroundColor: colors.navy,
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 28,
  },
  headline: {
    color: "#FFFFFF",
    fontSize: 26,
    fontWeight: "800",
    lineHeight: 32,
  },
  sub: { color: "rgba(255,255,255,0.85)", marginTop: 10, fontSize: 16, lineHeight: 23 },
  // The light brand teal reads well on navy (6.9:1).
  welcome: { color: colors.teal, marginTop: 14, fontWeight: "600", fontSize: 15 },
  heroBtn: { marginTop: 18, alignSelf: "flex-start", paddingHorizontal: 28 },
  visitCard: { ...card, marginHorizontal: 20, marginTop: 18 },
  visitLabel: { marginTop: 0, marginBottom: 0, fontSize: 12 },
  visitTitle: { marginTop: 6, fontSize: 17, fontWeight: "800", color: colors.navy },
  visitMeta: { marginTop: 4, color: colors.body, fontSize: 15 },
  visitBtn: { marginTop: 14, alignSelf: "flex-start" },
  section: {
    marginTop: 22,
    marginHorizontal: 20,
    marginBottom: 12,
    fontSize: 18,
    fontWeight: "800",
    color: colors.navy,
  },
  sectionCard: {
    ...card,
    marginHorizontal: 20,
    marginBottom: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  pressed: { opacity: 0.85 },
  sectionIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.tealTint,
    alignItems: "center",
    justifyContent: "center",
  },
  sectionBody: { flex: 1 },
  sectionName: { fontSize: 17, fontWeight: "800", color: colors.navy },
  sectionTagline: { marginTop: 4, color: colors.body, fontSize: 14, lineHeight: 19 },
  sectionDoctors: { marginTop: 6, color: colors.tealDark, fontWeight: "700", fontSize: 14 },
  plansCta: { marginHorizontal: 20, marginTop: 8 },
  errorBox: { marginHorizontal: 20, alignItems: "center", gap: 10 },
  error: { color: colors.danger, textAlign: "center" },
});
