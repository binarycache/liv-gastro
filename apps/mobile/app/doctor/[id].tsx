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
import { useLocalSearchParams, router } from "expo-router";
import { api, colors, Department, Doctor, errorText, formatInr } from "../../src/lib/api";
import { doctorImageSource } from "../../src/lib/doctor-images";

/**
 * The doctor's page: who they are, what they charge and which sections they
 * work in. Booking itself happens in the booking flow, which this screen opens
 * with the doctor (and the section, when there is only one) already chosen.
 */
export default function DoctorDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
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
        <ActivityIndicator color={colors.teal} />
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

  const photo = doctorImageSource(doctor);

  return (
    <ScrollView contentContainerStyle={styles.page}>
      {photo ? <Image source={photo} style={styles.photo} /> : null}
      <Text style={styles.name}>{doctor.name}</Text>
      <Text style={styles.specialty}>{doctor.specialty}</Text>
      <Text style={styles.bio}>{doctor.bio}</Text>
      <Text style={styles.fee}>{formatInr(doctor.fee)} / visit</Text>
      {doctor.registrationNumber ? (
        <Text style={styles.registration}>Reg. no. {doctor.registrationNumber}</Text>
      ) : null}

      {departments.length > 0 ? (
        <>
          <Text style={styles.section}>Works in</Text>
          <View style={styles.chipWrap}>
            {departments.map((d) => (
              <View key={d.id} style={styles.chip}>
                <Text style={styles.chipText}>{d.name}</Text>
              </View>
            ))}
          </View>
        </>
      ) : null}

      <Text style={styles.section}>Book</Text>
      <Text style={styles.muted}>
        Pick a day and a free time in the next step. A clinic visit is at the
        clinic in Lucknow; an online consultation is on your phone.
      </Text>
      <Pressable style={styles.primaryBtn} onPress={() => openBooking("clinic")}>
        <Text style={styles.primaryBtnText}>Book clinic visit</Text>
      </Pressable>
      <Pressable style={styles.secondaryBtn} onPress={() => openBooking("video")}>
        <Text style={styles.secondaryBtnText}>Book online consultation</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, paddingBottom: 40 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
  photo: {
    width: "100%",
    height: 220,
    borderRadius: 16,
    marginBottom: 16,
    backgroundColor: colors.muted,
  },
  name: { fontSize: 22, fontWeight: "800", color: colors.navy },
  specialty: { marginTop: 4, color: colors.teal, fontWeight: "700" },
  bio: { marginTop: 12, color: colors.body, lineHeight: 22 },
  fee: { marginTop: 14, fontSize: 24, fontWeight: "800", color: colors.navy },
  registration: { marginTop: 6, color: colors.body, fontSize: 12 },
  section: {
    marginTop: 22,
    marginBottom: 10,
    fontSize: 16,
    fontWeight: "800",
    color: colors.navy,
  },
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  chipText: { color: colors.navy, fontSize: 13, fontWeight: "600" },
  muted: { color: colors.body, lineHeight: 21 },
  primaryBtn: {
    marginTop: 16,
    backgroundColor: colors.teal,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
  },
  primaryBtnText: { color: "#fff", fontWeight: "800" },
  secondaryBtn: {
    marginTop: 10,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: colors.navy,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
  },
  secondaryBtnText: { color: colors.navy, fontWeight: "800" },
  error: { color: "#b91c1c", textAlign: "center" },
});
