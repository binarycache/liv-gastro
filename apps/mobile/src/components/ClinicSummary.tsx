import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as WebBrowser from "expo-web-browser";
import { API_URL, Appointment, colors } from "../lib/api";
import { clinicDate, formatLongDate } from "../lib/slot-format";

/**
 * What the admin sees on the Appointments tab instead of a visit list: today's
 * bookings at a glance, and a button to the website's admin page, where the rest is done.
 */
export function ClinicSummary({ items, now }: { items: Appointment[]; now: number }) {
  const today = clinicDate(now);
  const todays = items.filter((a) => a.slot?.date === today && a.status !== "cancelled");
  const online = todays.filter((a) => a.mode === "video").length;
  const clinic = todays.length - online;

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Clinic</Text>
      <Text style={styles.date}>{formatLongDate(today)}</Text>
      <Text style={styles.count}>
        {todays.length === 0
          ? "No bookings today"
          : todays.length === 1
            ? "1 booking today"
            : `${todays.length} bookings today`}
      </Text>
      {todays.length > 0 ? (
        <Text style={styles.split}>
          {clinic} at the clinic, {online} online {online === 1 ? "consultation" : "consultations"}
        </Text>
      ) : null}
      <Pressable
        style={styles.btn}
        onPress={() => WebBrowser.openBrowserAsync(`${API_URL}/admin`).catch(() => {})}
      >
        <Ionicons name="open-outline" size={16} color="#fff" />
        <Text style={styles.btnText}>Open admin on the website</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: "#fff",
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  title: { fontSize: 13, fontWeight: "800", letterSpacing: 0.6, textTransform: "uppercase", color: colors.teal },
  date: { marginTop: 6, color: colors.body, fontSize: 13 },
  count: { marginTop: 4, fontSize: 20, fontWeight: "800", color: colors.navy },
  split: { marginTop: 4, color: colors.body },
  btn: {
    marginTop: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: colors.blue,
    borderRadius: 12,
    paddingVertical: 12,
  },
  btnText: { color: "#fff", fontWeight: "700" },
});
