import { Text, StyleSheet, ColorValue } from "react-native";
import { Tabs } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors } from "../../src/lib/api";

type IconName = keyof typeof Ionicons.glyphMap;

function tabIcon(name: IconName, focusedName: IconName) {
  return ({ color, size, focused }: { color: ColorValue; size: number; focused: boolean }) => (
    <Ionicons name={focused ? focusedName : name} size={size} color={color} />
  );
}

/**
 * Two lines at 10 dp: "Gastro & Liver" and "General Physician" are too wide for
 * one line in a fifth of a 360 dp screen, and a truncated label reads badly.
 */
function tabLabel(text: string) {
  return ({ color }: { color: ColorValue; focused: boolean; position: string; children: string }) => (
    <Text style={[styles.tabLabel, { color }]} numberOfLines={2}>
      {text}
    </Text>
  );
}

export default function TabsLayout() {
  const insets = useSafeAreaInsets();

  return (
    <Tabs
      screenOptions={{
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
        tabBarLabelStyle: { fontSize: 10, fontWeight: "600" },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "LivGastro",
          tabBarLabel: tabLabel("Home"),
          tabBarIcon: tabIcon("home-outline", "home"),
        }}
      />
      <Tabs.Screen
        name="diabetes"
        options={{
          title: "Diabetes Care",
          tabBarLabel: tabLabel("Diabetes"),
          tabBarIcon: tabIcon("water-outline", "water"),
        }}
      />
      <Tabs.Screen
        name="gastro-liver"
        options={{
          title: "Gastro & Liver",
          tabBarLabel: tabLabel("Gastro & Liver"),
          tabBarIcon: tabIcon("fitness-outline", "fitness"),
        }}
      />
      <Tabs.Screen
        name="general-physician"
        options={{
          title: "General Physician",
          tabBarLabel: tabLabel("General Physician"),
          tabBarIcon: tabIcon("medkit-outline", "medkit"),
        }}
      />
      <Tabs.Screen
        name="appointments"
        options={{
          title: "Appointments",
          tabBarLabel: tabLabel("Appointments"),
          tabBarIcon: tabIcon("calendar-outline", "calendar"),
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  tabLabel: {
    fontSize: 10,
    lineHeight: 12,
    fontWeight: "600",
    textAlign: "center",
  },
});
