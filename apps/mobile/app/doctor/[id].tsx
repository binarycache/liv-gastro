import { useEffect, useState } from "react";
import { View, StyleSheet, ScrollView, ActivityIndicator } from "react-native";
import { Stack, useLocalSearchParams, router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api, Department, Doctor, errorText, formatInr } from "../../src/lib/api";
import { colors } from "../../src/lib/theme";
import { DoctorIntro, doctorText } from "../../src/components/DoctorCard";
import { Button, Tag, Text, card } from "../../src/components/ui";

/**
 * The doctor's page: who they are, what they charge and which sections they
 * work in. Booking itself happens in the booking flow, which this screen opens
 * with the doctor (and the section, when there is only one) already chosen.
 */
export default function DoctorDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const [doctor, setDoctor] = useState<Doctor | null>(null);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!id) return;
    let live = true;
    Promise.all([api.doctor(id), api.departments()])
      .then(([d, sections]) => {
        if (!live) return;
        setDoctor(d);
        setDepartments(sections.filter((s) => s.doctors.some((doc) => doc.id === d.id)));
      })
      .catch((e) => {
        if (live) setError(errorText(e, "Could not load this doctor."));
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [id]);

  function openBooking(mode: "clinic" | "video") {
    if (!id) return;
    const section = departments[0]?.id;
    const query = [
      section ? `department=${encodeURIComponent(section)}` : "",
      `doctor=${encodeURIComponent(id)}`,
      `mode=${mode}`,
    ]
      .filter(Boolean)
      .join("&");
    router.push(`/book?${query}`);
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.tealDark} />
      </View>
    );
  }

  if (!doctor) {
    return (
      <View style={styles.center}>
        <Text style={styles.error}>{error || "Doctor not found"}</Text>
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={[styles.page, { paddingBottom: 40 + insets.bottom }]}>
      <Stack.Screen options={{ title: doctor.name }} />
      <View style={styles.card}>
        <DoctorIntro doctor={doctor} size={120} showName={false}>
          <Text style={[doctorText.specialty, styles.first]}>{doctor.specialty}</Text>
          <Text style={doctorText.small}>{doctor.experienceYears} years experience</Text>
          <Text style={doctorText.fee}>{formatInr(doctor.fee)} / visit</Text>
          {doctor.registrationNumber ? (
            <Text style={doctorText.small}>Reg. no. {doctor.registrationNumber}</Text>
          ) : null}
        </DoctorIntro>
        {doctor.bio ? <Text style={styles.bio}>{doctor.bio}</Text> : null}
      </View>

      {departments.length > 0 ? (
        <>
          <Text style={styles.section} accessibilityRole="header">
            Works in
          </Text>
          <View style={styles.chipWrap}>
            {departments.map((d) => (
              <Tag key={d.id} label={d.shortName || d.name} />
            ))}
          </View>
        </>
      ) : null}

      <Text style={styles.section} accessibilityRole="header">
        Book
      </Text>
      <Text style={styles.muted}>
        Pick a day and a free time in the next step. A clinic visit is at the
        clinic in Lucknow; an online consultation is on your phone.
      </Text>
      <View style={styles.actions}>
        <Button label="Book clinic visit" onPress={() => openBooking("clinic")} />
        <Button label="Book online consultation" variant="secondary" onPress={() => openBooking("video")} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
  card: { ...card },
  first: { marginTop: 0 },
  bio: { marginTop: 14, color: colors.body, lineHeight: 22, fontSize: 15 },
  section: {
    marginTop: 22,
    marginBottom: 10,
    fontSize: 18,
    fontWeight: "800",
    color: colors.navy,
  },
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  muted: { color: colors.body, lineHeight: 22, fontSize: 15 },
  actions: { marginTop: 16, gap: 10 },
  error: { color: colors.danger, textAlign: "center" },
});
