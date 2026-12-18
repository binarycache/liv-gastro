import { StyleSheet, View } from "react-native";
import * as WebBrowser from "expo-web-browser";
import { API_URL, Appointment } from "../lib/api";
import { colors } from "../lib/theme";
import { clinicDate, formatLongDate } from "../lib/slot-format";
import { Button, Overline, Text, card } from "./ui";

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
      <Overline style={styles.title}>Clinic</Overline>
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
      <Button
        label="Open admin on the website"
        icon="open-outline"
        onPress={() => WebBrowser.openBrowserAsync(`${API_URL}/admin`).catch(() => {})}
        style={styles.btn}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { ...card },
  title: { marginTop: 0, marginBottom: 0 },
  date: { marginTop: 6, color: colors.body, fontSize: 14 },
  count: { marginTop: 4, fontSize: 22, fontWeight: "800", color: colors.navy },
  split: { marginTop: 4, color: colors.body, fontSize: 15 },
  btn: { marginTop: 16 },
});
