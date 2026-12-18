import { StyleSheet, type StyleProp, type TextStyle } from "react-native";
import { colors } from "../lib/theme";
import { Text } from "./ui";

/** The reminder patients see where they book and where they join a video visit. */
export const DOCTOR_REMINDER =
  "For emergencies call 112. Always talk to your doctor before making medical decisions.";

/** One quiet line of helper text, not a warning box. */
export function DoctorReminder({ style }: { style?: StyleProp<TextStyle> }) {
  return <Text style={[styles.text, style]}>{DOCTOR_REMINDER}</Text>;
}

const styles = StyleSheet.create({
  text: { color: colors.body, fontSize: 13, lineHeight: 18, textAlign: "center" },
});
