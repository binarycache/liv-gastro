import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { router } from "expo-router";
import { api, colors, Department, Doctor, formatInr } from "../lib/api";
import { doctorImageSource } from "../lib/doctor-images";

type Props = {
  /** The section id from GET /api/departments: diabetes, gastro-liver, general-physician. */
  departmentId: string;
};

function initials(name: string) {
  return name
    .replace(/^Dr\.?\s*/i, "")
    .split(" ")
    .map((part) => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

/**
 * One clinic section: its name and tagline, the doctors who work in it, what it
 * treats, and the two ways to book (a clinic visit or an online consultation).
 * Shared by the three section tabs.
 */
export function SectionScreen({ departmentId }: Props) {
  const [department, setDepartment] = useState<Department | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    setLoading(true);
    setError("");
    api
      .departments()
      .then((list) => setDepartment(list.find((d) => d.id === departmentId) ?? null))
      .catch((e) =>
        setError(e instanceof Error ? e.message : "Could not load this section.")
      )
      .finally(() => setLoading(false));
  }, [departmentId]);

  useEffect(load, [load]);

  function openBooking(doctor: Doctor, mode: "clinic" | "video") {
    router.push(
      `/book?department=${encodeURIComponent(departmentId)}&doctor=${encodeURIComponent(
        doctor.id
      )}&mode=${mode}`
    );
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.teal} />
        <Text style={styles.muted}>Loading this section...</Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.center}>
        <Text style={styles.errorTitle}>This section did not load</Text>
        <Text style={styles.error}>{error}</Text>
        <Pressable style={styles.retryBtn} onPress={load}>
          <Text style={styles.retryText}>Try again</Text>
        </Pressable>
      </View>
    );
  }

  if (!department) {
    return (
      <View style={styles.center}>
        <Text style={styles.errorTitle}>This section is not available yet</Text>
        <Text style={styles.muted}>
          The clinic has not published this section. Please check back soon.
        </Text>
        <Pressable style={styles.retryBtn} onPress={load}>
          <Text style={styles.retryText}>Try again</Text>
        </Pressable>
      </View>
    );
  }

  const doctors = department.doctors ?? [];

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <View style={styles.header}>
        <Text style={styles.name}>{department.name}</Text>
        {department.tagline ? <Text style={styles.tagline}>{department.tagline}</Text> : null}
      </View>

      {doctors.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>No doctor listed yet</Text>
          <Text style={styles.muted}>
            This section has no doctor on the app yet. Please check back soon.
          </Text>
        </View>
      ) : (
        doctors.map((doctor) => {
          const photo = doctorImageSource(doctor);
          return (
            <View key={doctor.id} style={styles.card}>
              {photo ? (
                <Image source={photo} style={styles.photo} />
              ) : (
                <View style={[styles.photoFallback, { backgroundColor: doctor.imageColor }]}>
                  <Text style={styles.photoInitials}>{initials(doctor.name)}</Text>
                </View>
              )}
              <View style={styles.cardBody}>
                <Text style={styles.doctorName}>{doctor.name}</Text>
                {doctor.qualifications ? (
                  <Text style={styles.qualifications}>{doctor.qualifications}</Text>
                ) : null}
                <Text style={styles.meta}>{doctor.experienceYears} years experience</Text>
                <Text style={styles.fee}>{formatInr(doctor.fee)} / visit</Text>
                {doctor.registrationNumber ? (
                  <Text style={styles.registration}>
                    Reg. no. {doctor.registrationNumber}
                  </Text>
                ) : null}
                <View style={styles.actions}>
                  <Pressable
                    style={[styles.primaryBtn, styles.actionBtn]}
                    onPress={() => openBooking(doctor, "clinic")}
                  >
                    <Text style={styles.primaryBtnText}>Book clinic visit</Text>
                  </Pressable>
                  <Pressable
                    style={[styles.secondaryBtn, styles.actionBtn]}
                    onPress={() => openBooking(doctor, "video")}
                  >
                    <Text style={styles.secondaryBtnText}>Book online consultation</Text>
                  </Pressable>
                </View>
              </View>
            </View>
          );
        })
      )}

      <Text style={styles.sectionTitle}>What we treat</Text>
      {department.conditions.length === 0 ? (
        <Text style={styles.muted}>The clinic has not listed conditions for this section.</Text>
      ) : (
        <View style={styles.conditionWrap}>
          {department.conditions.map((condition) => (
            <View key={condition} style={styles.conditionChip}>
              <Text style={styles.conditionText}>{condition}</Text>
            </View>
          ))}
        </View>
      )}

      {doctors.length === 0 ? (
        <Text style={styles.muted}>Booking opens when a doctor joins this section.</Text>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, paddingBottom: 40 },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    gap: 10,
  },
  header: { marginBottom: 16 },
  name: { fontSize: 22, fontWeight: "800", color: colors.navy },
  tagline: { marginTop: 6, color: colors.body, lineHeight: 21 },
  card: {
    backgroundColor: "#fff",
    borderRadius: 16,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    marginBottom: 14,
  },
  photo: { width: "100%", height: 200, backgroundColor: colors.muted },
  photoFallback: {
    width: "100%",
    height: 160,
    alignItems: "center",
    justifyContent: "center",
  },
  photoInitials: { color: "#fff", fontWeight: "800", fontSize: 28 },
  cardBody: { padding: 16, alignItems: "center" },
  doctorName: {
    fontSize: 17,
    fontWeight: "800",
    color: colors.navy,
    textAlign: "center",
  },
  qualifications: {
    marginTop: 6,
    color: colors.body,
    textAlign: "center",
    lineHeight: 20,
  },
  meta: { marginTop: 8, color: colors.teal, fontWeight: "700", fontSize: 13 },
  fee: { marginTop: 8, fontSize: 20, fontWeight: "800", color: colors.navy },
  registration: { marginTop: 6, color: colors.body, fontSize: 12 },
  sectionTitle: {
    marginTop: 10,
    marginBottom: 10,
    fontSize: 17,
    fontWeight: "800",
    color: colors.navy,
  },
  conditionWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  conditionChip: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  conditionText: { color: colors.navy, fontSize: 13, fontWeight: "600" },
  actions: {
    alignSelf: "stretch",
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 14,
  },
  actionBtn: { justifyContent: "center", flexGrow: 1, flexBasis: 150, marginTop: 0, paddingHorizontal: 10 },
  primaryBtn: {
    marginTop: 22,
    backgroundColor: colors.teal,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
  },
  primaryBtnText: { color: "#fff", fontWeight: "800", textAlign: "center" },
  secondaryBtn: {
    marginTop: 10,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: colors.navy,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
  },
  secondaryBtnText: { color: colors.navy, fontWeight: "800", textAlign: "center" },
  empty: {
    backgroundColor: "#fff",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    padding: 20,
    marginBottom: 14,
    alignItems: "center",
  },
  emptyTitle: { fontWeight: "800", color: colors.navy, marginBottom: 6 },
  muted: { color: colors.body, textAlign: "center" },
  errorTitle: { fontSize: 17, fontWeight: "800", color: colors.navy, textAlign: "center" },
  error: { color: "#b91c1c", textAlign: "center" },
  retryBtn: {
    marginTop: 6,
    backgroundColor: colors.teal,
    borderRadius: 12,
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  retryText: { color: "#fff", fontWeight: "700" },
});
