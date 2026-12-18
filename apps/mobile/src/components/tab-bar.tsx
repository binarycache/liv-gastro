import { Platform, StyleSheet, type ColorValue } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ANDROID_HEADER_HEIGHT, colors, headerOptions } from "../lib/theme";
import { Text, type IconName } from "./ui";

export type { IconName };

export function tabIcon(name: IconName, focusedName: IconName) {
  return ({ color, size, focused }: { color: ColorValue; size: number; focused: boolean }) => (
    <Ionicons name={focused ? focusedName : name} size={size} color={color} />
  );
}

/**
 * One line at 11 dp, shrunk a little only when a label is too wide for its tab
 * ("General Physician" in a fifth of a 360 dp screen).
 */
export function tabLabel(text: string) {
  return ({ color }: { color: ColorValue; focused: boolean; position: string; children: string }) => (
    <Text
      style={[styles.tabLabel, { color }]}
      numberOfLines={1}
      adjustsFontSizeToFit
      minimumFontScale={0.8}
    >
      {text}
    </Text>
  );
}

/**
 * The look both tab bars share: the same navy header as the stack screens (same
 * title style and height), a dark teal active tab and grey inactive tabs that
 * stay readable, and room for the system bar.
 */
export function useTabScreenOptions() {
  const insets = useSafeAreaInsets();
  const header = headerOptions();
  return {
    ...header,
    headerStyle: {
      ...header.headerStyle,
      // The tab header is drawn by JavaScript and is 8 dp taller than the native
      // stack header on Android by default; match the stack screens.
      ...(Platform.OS === "android" ? { height: insets.top + ANDROID_HEADER_HEIGHT } : null),
    },
    sceneStyle: { backgroundColor: colors.bg },
    tabBarActiveTintColor: colors.tealDark,
    tabBarInactiveTintColor: colors.body,
    tabBarStyle: {
      backgroundColor: colors.surface,
      borderTopColor: colors.border,
      height: 66 + insets.bottom,
      paddingTop: 6,
      paddingBottom: insets.bottom,
    },
  };
}

const styles = StyleSheet.create({
  tabLabel: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: "600",
    textAlign: "center",
  },
});
