import { View, Text, Image, StyleSheet, ActivityIndicator } from "react-native";
import { colors } from "../lib/theme";

const logo = require("../../assets/splash-icon.png");

/** Branded boot screen shown while auth / app shell finishes loading. */
export function BootSplash() {
  return (
    <View style={styles.root} accessibilityLabel="LivGastro is loading">
      <View style={styles.glow} />
      <Image source={logo} style={styles.logo} resizeMode="contain" />
      <Text style={styles.brand}>LivGastro</Text>
      <Text style={styles.tag}>Liver · Gastro · Diabetes care</Text>
      <ActivityIndicator color="#6ec1e4" style={styles.spinner} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.navy,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 32,
  },
  glow: {
    position: "absolute",
    width: 280,
    height: 280,
    borderRadius: 140,
    backgroundColor: "rgba(110, 193, 228, 0.12)",
  },
  logo: {
    width: 132,
    height: 132,
  },
  brand: {
    marginTop: 22,
    color: "#fff",
    fontSize: 28,
    fontWeight: "800",
    letterSpacing: 0.4,
  },
  tag: {
    marginTop: 8,
    color: "rgba(255,255,255,0.72)",
    fontSize: 14,
    fontWeight: "500",
  },
  spinner: {
    marginTop: 28,
  },
});
