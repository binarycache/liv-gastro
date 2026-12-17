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
import { Link } from "expo-router";
import { api, colors, Doctor, formatInr } from "../../src/lib/api";
import { doctorImageSource } from "../../src/lib/doctor-images";

export default function DoctorsScreen() {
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
      <Text style={styles.lead}>Browse our team and book an open slot.</Text>
      {loading && <ActivityIndicator color={colors.teal} />}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {doctors.map((d) => {
        const photo = doctorImageSource(d);
        return (
          <Link key={d.id} href={`/doctor/${d.id}`} asChild>
            <Pressable style={styles.card}>
              {photo ? (
                <Image source={photo} style={styles.photo} />
              ) : (
                <View style={[styles.avatar, { backgroundColor: d.imageColor }]}>
                  <Text style={styles.avatarText}>
                    {d.name
                      .replace(/^Dr\.?\s*/i, "")
                      .split(" ")
                      .map((p) => p[0])
                      .slice(0, 2)
                      .join("")
                      .toUpperCase()}
                  </Text>
                </View>
              )}
              <View style={styles.body}>
                <Text style={styles.name}>{d.name}</Text>
                <Text style={styles.specialty}>{d.specialty}</Text>
                <Text style={styles.bio} numberOfLines={3}>
                  {d.bio}
                </Text>
                <Text style={styles.meta}>
                  {d.experienceYears} yrs · {formatInr(d.fee)} / visit
                </Text>
                <Text style={styles.cta}>View profile & book →</Text>
              </View>
            </Pressable>
          </Link>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, paddingBottom: 40, gap: 14 },
  lead: { color: colors.body, marginBottom: 4, textAlign: "center" },
  card: {
    backgroundColor: "#fff",
    borderRadius: 16,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  photo: { width: "100%", height: 200, backgroundColor: colors.muted },
  avatar: {
    width: "100%",
    height: 160,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { color: "#fff", fontWeight: "800", fontSize: 28 },
  body: { padding: 16, alignItems: "center" },
  name: { fontSize: 17, fontWeight: "800", color: colors.navy, textAlign: "center" },
  specialty: {
    marginTop: 4,
    color: colors.teal,
    fontWeight: "600",
    textAlign: "center",
    fontSize: 13,
  },
  bio: { marginTop: 10, color: colors.body, textAlign: "center", lineHeight: 20 },
  meta: { marginTop: 12, fontWeight: "700", color: colors.navy },
  cta: { marginTop: 8, color: colors.teal, fontWeight: "700" },
  error: { color: "#b91c1c" },
});
