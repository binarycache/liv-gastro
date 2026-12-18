import type { ColorValue } from "react-native";
import { Tabs } from "expo-router";
import { tabIcon, tabLabel, useTabScreenOptions } from "../../src/components/tab-bar";
import { BrandTitle } from "../../src/components/Brand";
import { ProfileButton } from "../../src/components/ProfileButton";
import { useAuth } from "../../src/lib/auth";

// Each section has one name: the header title and the tab label are its short name.
export default function TabsLayout() {
  const baseOptions = useTabScreenOptions();
  const { user } = useAuth();
  // A patient's Profile (privacy, terms, Delete account) opens from every tab's header.
  // The admin uses these tabs too and has no account to delete, so no button.
  const screenOptions =
    user?.role === "PATIENT"
      ? {
          ...baseOptions,
          headerRight: ({ tintColor }: { tintColor?: ColorValue }) => <ProfileButton tintColor={tintColor} />,
        }
      : baseOptions;

  return (
    <Tabs screenOptions={screenOptions}>
      <Tabs.Screen
        name="index"
        options={{
          title: "LivGastro",
          headerTitle: ({ tintColor }) => <BrandTitle tintColor={tintColor} />,
          tabBarLabel: tabLabel("Home"),
          tabBarIcon: tabIcon("home-outline", "home"),
        }}
      />
      <Tabs.Screen
        name="diabetes"
        options={{
          title: "Diabetes",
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
