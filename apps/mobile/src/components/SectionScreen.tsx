import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { api, Department, Doctor, formatInr } from "../lib/api";
import { colors } from "../lib/theme";
import { DoctorIntro, doctorText } from "./DoctorCard";
import { Button, EmptyState, Tag, Text, card } from "./ui";

type Props = {
  /** The section id from GET /api/departments: diabetes, gastro-liver, general-physician. */
  departmentId: string;
};

/**
 * One clinic section: its tagline, the doctors who work in it, what it treats,
 * and the two ways to book (a clinic visit or an online consultation). Shared by
 * the three section tabs; the header carries the section's name.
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
        <ActivityIndicator color={colors.tealDark} />
        <Text style={styles.muted}>Loading this section...</Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.center}>
        <EmptyState
          icon="cloud-offline-outline"
          title="This section did not load"
          message={error}
          action={{ label: "Try again", onPress: load }}
          style={styles.centerCard}
        />
      </View>
    );
  }

  if (!department) {
    return (
      <View style={styles.center}>
        <EmptyState
          icon="time-outline"
          title="This section is not available yet"
          message="The clinic has not published this section. Please check back soon."
          action={{ label: "Try again", onPress: load }}
          style={styles.centerCard}
        />
      </View>
    );
  }

  const doctors = department.doctors ?? [];

  return (
    <ScrollView contentContainerStyle={styles.page}>
      {department.tagline ? <Text style={styles.tagline}>{department.tagline}</Text> : null}

      {doctors.length === 0 ? (
        <EmptyState
          icon="person-outline"
          title="No doctor listed yet"
          message="This section has no doctor on the app yet. Please check back soon."
          style={styles.block}
        />
      ) : (
        doctors.map((doctor) => (
          <View key={doctor.id} style={styles.card}>
            <DoctorIntro doctor={doctor}>
              {doctor.qualifications ? (
                <Text style={doctorText.detail}>{doctor.qualifications}</Text>
              ) : null}
              <Text style={doctorText.specialty}>{doctor.experienceYears} years experience</Text>
              <Text style={doctorText.fee}>{formatInr(doctor.fee)} / visit</Text>
              {doctor.registrationNumber ? (
                <Text style={doctorText.small}>Reg. no. {doctor.registrationNumber}</Text>
              ) : null}
            </DoctorIntro>
            <View style={styles.actions}>
              <Button label="Book clinic visit" onPress={() => openBooking(doctor, "clinic")} />
              <Button
                label="Book online consultation"
                variant="secondary"
                onPress={() => openBooking(doctor, "video")}
              />
            </View>
          </View>
        ))
      )}

      <Text style={styles.sectionTitle} accessibilityRole="header">
        What we treat
      </Text>
      {department.conditions.length === 0 ? (
        <Text style={styles.muted}>The clinic has not listed conditions for this section.</Text>
      ) : (
        <View style={styles.conditionWrap}>
          {department.conditions.map((condition) => (
            <Tag key={condition} label={condition} />
          ))}
        </View>
      )}

      {doctors.length === 0 ? (
        <Text style={[styles.muted, styles.block]}>Booking opens when a doctor joins this section.</Text>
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
    padding: 20,
    gap: 10,
  },
  centerCard: { alignSelf: "stretch" },
  tagline: { color: colors.body, fontSize: 16, lineHeight: 23, marginBottom: 16 },
  card: { ...card, marginBottom: 14 },
  actions: { marginTop: 16, gap: 10 },
  block: { marginBottom: 14 },
  sectionTitle: {
    marginTop: 10,
    marginBottom: 10,
    fontSize: 18,
    fontWeight: "800",
    color: colors.navy,
  },
  conditionWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  muted: { color: colors.body, textAlign: "center" },
});
