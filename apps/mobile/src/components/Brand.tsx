import { StyleSheet, View, type ColorValue } from "react-native";
import { Image } from "expo-image";
import { headerTitleStyle } from "../lib/theme";
import { Text } from "./ui";

const LOGO = require("../../assets/brand/livgastro-logo.png");

/** The clinic's badge on a white disc with the name beside it: the Home header's brand mark. */
export function BrandTitle({ tintColor = "#FFFFFF" }: { tintColor?: ColorValue }) {
  return (
    <View style={styles.row} accessible accessibilityRole="header" accessibilityLabel="LivGastro">
      <View style={styles.disc}>
        <Image source={LOGO} style={styles.logo} contentFit="contain" />
      </View>
      <Text style={[headerTitleStyle(), { color: tintColor }]}>LivGastro</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  disc: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  logo: { width: 34, height: 34 },
});
