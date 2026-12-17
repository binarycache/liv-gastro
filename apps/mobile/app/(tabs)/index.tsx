import { useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  ActivityIndicator,
  Image,
} from "react-native";
import { Link, router } from "expo-router";
import { api, colors, Doctor, formatInr } from "../../src/lib/api";
import { useAuth } from "../../src/lib/auth";
import { doctorImageSource } from "../../src/lib/doctor-images";

export default function HomeScreen() {
  const { user } = useAuth();
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    api
      .doctors()
      .then(setDoctors)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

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

      <Text style={styles.section}>Our specialists</Text>
      {loading && <ActivityIndicator color={colors.teal} />}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {doctors.slice(0, 2).map((d) => {
        const photo = doctorImageSource(d);
        return (
          <Link key={d.id} href={`/doctor/${d.id}`} asChild>
            <Pressable style={styles.card}>
              {photo ? (
                <Image source={photo} style={styles.photo} />
              ) : (
                <View style={[styles.photoFallback, { backgroundColor: d.imageColor }]} />
              )}
              <View style={styles.cardBody}>
                <Text style={styles.cardTitle}>{d.name}</Text>
                <Text style={styles.cardMeta}>{d.specialty}</Text>
                <Text style={styles.fee}>{formatInr(d.fee)} / visit</Text>
                <View style={styles.bookRow}>
                  {photo ? (
                    <Image source={photo} style={styles.thumb} />
                  ) : null}
                  <Text style={styles.link}>Book appointment →</Text>
                </View>
              </View>
            </Pressable>
          </Link>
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
  section: {
    marginTop: 22,
    marginHorizontal: 20,
    marginBottom: 12,
    fontSize: 18,
    fontWeight: "800",
    color: colors.navy,
  },
  card: {
    marginHorizontal: 20,
    marginBottom: 12,
    backgroundColor: "#fff",
    borderRadius: 16,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  photo: { width: "100%", height: 180, backgroundColor: colors.muted },
  photoFallback: { width: "100%", height: 180 },
  cardBody: { padding: 16, alignItems: "center" },
  cardTitle: { fontSize: 16, fontWeight: "800", color: colors.navy, textAlign: "center" },
  cardMeta: {
    marginTop: 4,
    color: colors.teal,
    fontWeight: "600",
    fontSize: 13,
    textAlign: "center",
  },
  fee: { marginTop: 10, fontSize: 20, fontWeight: "800", color: colors.navy },
  bookRow: { marginTop: 12, flexDirection: "row", alignItems: "center", gap: 8 },
  thumb: { width: 28, height: 28, borderRadius: 14 },
  link: { color: colors.teal, fontWeight: "700" },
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
  error: { color: "#b91c1c", marginHorizontal: 20 },
});
