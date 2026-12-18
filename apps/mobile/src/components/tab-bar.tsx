import { Text, StyleSheet, ColorValue } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors } from "../lib/api";

export type IconName = keyof typeof Ionicons.glyphMap;

export function tabIcon(name: IconName, focusedName: IconName) {
  return ({ color, size, focused }: { color: ColorValue; size: number; focused: boolean }) => (
    <Ionicons name={focused ? focusedName : name} size={size} color={color} />
  );
}

/**
 * Two lines at 10 dp: "Gastro & Liver" and "General Physician" are too wide for
 * one line in a fifth of a 360 dp screen, and a truncated label reads badly.
 */
export function tabLabel(text: string) {
  return ({ color }: { color: ColorValue; focused: boolean; position: string; children: string }) => (
    <Text style={[styles.tabLabel, { color }]} numberOfLines={2}>
      {text}
    </Text>
  );
}

/** The look both tab bars share: navy header, teal active tab, room for the system bar. */
export function useTabScreenOptions() {
  const insets = useSafeAreaInsets();
  return {
    headerStyle: { backgroundColor: colors.navy },
    headerTintColor: "#fff",
    tabBarActiveTintColor: colors.teal,
    tabBarInactiveTintColor: "#94a3b8",
    tabBarStyle: {
      backgroundColor: "#fff",
      borderTopColor: "#e2e8f0",
      height: 66 + insets.bottom,
      paddingTop: 6,
      paddingBottom: insets.bottom,
    },
    tabBarLabelStyle: { fontSize: 10, fontWeight: "600" as const },
  };
}

const styles = StyleSheet.create({
  tabLabel: {
    fontSize: 10,
    lineHeight: 12,
    fontWeight: "600",
    textAlign: "center",
  },
});
