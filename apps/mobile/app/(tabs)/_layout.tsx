import { Tabs } from "expo-router";
import { tabIcon, tabLabel, useTabScreenOptions } from "../../src/components/tab-bar";
import { BrandTitle } from "../../src/components/Brand";

// Each section has one name: the header title and the tab label are its short name.
export default function TabsLayout() {
  const screenOptions = useTabScreenOptions();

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
