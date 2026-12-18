import { StyleSheet, Text, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { colors } from "../src/lib/api";

/**
 * Placeholder for the booking flow (s2.c3). It shows the three values the
 * section screen hands over, so the hand-off is visible until the real flow
 * lands: the section, the doctor and the visit mode.
 */
export default function BookScreen() {
  const { department, doctor, mode } = useLocalSearchParams<{
    department?: string;
    doctor?: string;
    mode?: string;
  }>();

  return (
    <View style={styles.page}>
      <Text style={styles.title}>Book your visit</Text>
      <Text style={styles.lead}>
        The booking flow arrives in the next step. Your choices are already here:
      </Text>
      <View style={styles.card}>
        <Text style={styles.row}>
          Section: <Text style={styles.value}>{department || "not set"}</Text>
        </Text>
        <Text style={styles.row}>
          Doctor: <Text style={styles.value}>{doctor || "not set"}</Text>
        </Text>
        <Text style={styles.row}>
          Mode: <Text style={styles.value}>{mode || "not set"}</Text>
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, padding: 20, backgroundColor: colors.bg },
  title: { fontSize: 22, fontWeight: "800", color: colors.navy },
  lead: { marginTop: 8, color: colors.body, lineHeight: 21 },
  card: {
    marginTop: 18,
    backgroundColor: "#fff",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    padding: 16,
    gap: 10,
  },
  row: { color: colors.body, fontSize: 15 },
  value: { color: colors.navy, fontWeight: "800" },
});
