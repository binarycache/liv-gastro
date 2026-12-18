import { Pressable, StyleSheet, type ColorValue } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { Text } from "./ui";

/** The way into the patient's Profile: in the right corner of the tab headers. */
export function ProfileButton({ tintColor }: { tintColor?: ColorValue }) {
  const color: ColorValue = tintColor ?? "#FFFFFF";
  return (
    <Pressable
      onPress={() => router.push("/account")}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityLabel="Profile"
    >
      <Ionicons name="person-circle-outline" size={24} color={color} />
      <Text style={[styles.label, { color }]}>Profile</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 48,
    minWidth: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 14,
  },
  pressed: { opacity: 0.7 },
  label: { fontSize: 15, fontWeight: "700" },
});
