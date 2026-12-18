import { StyleSheet, type StyleProp, type TextStyle } from "react-native";
import { colors } from "../lib/theme";
import { openLegalPage } from "../lib/legal";
import { Text } from "./ui";

/** The one line under the sign-in and sign-up buttons, with both pages one tap away. */
export function LegalAgreement({ style }: { style?: StyleProp<TextStyle> }) {
  return (
    <Text style={[styles.line, style]}>
      By continuing you agree to the{" "}
      <Text
        style={styles.link}
        accessibilityRole="link"
        onPress={() => openLegalPage("terms")}
      >
        Terms
      </Text>{" "}
      and{" "}
      <Text
        style={styles.link}
        accessibilityRole="link"
        onPress={() => openLegalPage("privacy")}
      >
        Privacy Policy
      </Text>
      .
    </Text>
  );
}

const styles = StyleSheet.create({
  line: { color: colors.body, fontSize: 14, lineHeight: 20, textAlign: "center" },
  link: { color: colors.link, fontWeight: "700", textDecorationLine: "underline" },
});
