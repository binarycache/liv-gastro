import { Tabs } from "expo-router";
import { tabIcon, tabLabel, useTabScreenOptions } from "../../src/components/tab-bar";

export default function TabsLayout() {
  const screenOptions = useTabScreenOptions();

  return (
    <Tabs screenOptions={screenOptions}>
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
