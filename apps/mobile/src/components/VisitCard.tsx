import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { colors } from "../lib/theme";
import { ModePill, StatusPill, Text, card } from "./ui";

/**
 * The card of one visit, the same for the patient and the doctor: who on the
 * first line with the kind of visit at the right, when on the second line with
 * the status at the right, then the screen's own lines and buttons.
 */
export function VisitCard({
  title,
  mode,
  when,
  status,
  children,
}: {
  title: string;
  mode?: string | null;
  when: string;
  status: string;
  children?: ReactNode;
}) {
  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <Text style={styles.title}>{title}</Text>
        <ModePill mode={mode} style={styles.pill} />
      </View>
      <View style={[styles.row, styles.whenRow]}>
        <Text style={styles.when}>{when}</Text>
        <StatusPill status={status} style={styles.pill} />
      </View>
      {children}
    </View>
  );
}

export const visitText = StyleSheet.create({
  meta: { marginTop: 6, color: colors.body, fontSize: 14, lineHeight: 20 },
  hint: { marginTop: 8, color: colors.body, fontSize: 13, lineHeight: 18 },
});

const styles = StyleSheet.create({
  card: { ...card, padding: 14, marginBottom: 12 },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  whenRow: { marginTop: 8 },
  title: { flex: 1, fontWeight: "800", color: colors.navy, fontSize: 16 },
  when: { flex: 1, color: colors.navy, fontWeight: "700", fontSize: 15 },
  pill: { alignSelf: "center" },
});
