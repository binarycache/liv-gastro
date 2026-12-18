import { useEffect, useState } from "react";
import { View, StyleSheet, ScrollView, Pressable, ActivityIndicator } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api, Doctor, formatInr } from "../src/lib/api";
import { colors } from "../src/lib/theme";
import { DoctorIntro, doctorText } from "../src/components/DoctorCard";
import { Text, card } from "../src/components/ui";

export default function DoctorsScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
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
    <ScrollView contentContainerStyle={[styles.page, { paddingBottom: 40 + insets.bottom }]}>
      <Text style={styles.lead}>Browse our team and book an open slot.</Text>
      {loading && <ActivityIndicator color={colors.tealDark} />}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {doctors.map((d) => (
        <Pressable
          key={d.id}
          onPress={() => router.push(`/doctor/${d.id}`)}
          style={({ pressed }) => [styles.card, pressed && styles.pressed]}
          accessibilityRole="button"
        >
          <DoctorIntro doctor={d}>
            <Text style={doctorText.specialty}>{d.specialty}</Text>
            <Text style={doctorText.small}>{d.experienceYears} years experience</Text>
            <Text style={doctorText.fee}>{formatInr(d.fee)} / visit</Text>
          </DoctorIntro>
          <Text style={styles.bio} numberOfLines={3}>
            {d.bio}
          </Text>
          <View style={styles.ctaRow}>
            <Text style={styles.cta}>View profile & book</Text>
            <Ionicons name="chevron-forward" size={18} color={colors.link} />
          </View>
        </Pressable>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, gap: 14 },
  lead: { color: colors.body, fontSize: 16, lineHeight: 23 },
  card: { ...card },
  pressed: { opacity: 0.85 },
  bio: { marginTop: 14, color: colors.body, lineHeight: 21, fontSize: 15 },
  ctaRow: {
    marginTop: 8,
    minHeight: 40,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  cta: { color: colors.link, fontWeight: "700", fontSize: 15 },
  error: { color: colors.danger },
});
