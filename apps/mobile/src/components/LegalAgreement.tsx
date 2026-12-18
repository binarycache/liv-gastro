import { Pressable, StyleSheet, View, type Insets, type StyleProp, type ViewStyle } from "react-native";
import { colors } from "../lib/theme";
import { openLegalPage } from "../lib/legal";
import { Text } from "./ui";

/** The 14 dp above and below a 20 dp line that make each link 48 dp tall to the finger. */
const SLOP = 14;
const LINK_SLOP: Insets = { top: SLOP, bottom: SLOP, left: 6, right: 6 };

/** One legal page link: its own pressable, so the tap area can be bigger than the text. */
function LegalLink({ label, page, after }: { label: string; page: "terms" | "privacy"; after?: string }) {
  return (
    <Pressable
      onPress={() => openLegalPage(page)}
      hitSlop={LINK_SLOP}
      accessibilityRole="link"
      accessibilityLabel={label}
    >
      <Text style={styles.text}>
        <Text style={styles.link}>{label}</Text>
        {after}
      </Text>
    </Pressable>
  );
}

/**
 * The one line under the sign-in and sign-up buttons, with both pages one tap away.
 * It wraps like a sentence; each link is a pressable whose touch area is 48 dp tall,
 * and the line keeps that room above and below it so the whole area takes taps.
 */
export function LegalAgreement({ style }: { style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.line, style]}>
      <Text style={styles.text}>By continuing you agree to the</Text>
      <LegalLink label="Terms" page="terms" />
      <Text style={styles.text}>and</Text>
      <LegalLink label="Privacy Policy" page="privacy" after="." />
    </View>
  );
}

const styles = StyleSheet.create({
  line: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    alignItems: "center",
    columnGap: 4,
    paddingVertical: SLOP,
  },
  text: { color: colors.body, fontSize: 14, lineHeight: 20, textAlign: "center" },
  link: { color: colors.link, fontWeight: "700", textDecorationLine: "underline" },
});
