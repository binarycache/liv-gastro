import { Tabs } from "expo-router";
import { tabIcon, tabLabel, useTabScreenOptions } from "../../src/components/tab-bar";

/** The doctor's three tabs. Only a signed-in doctor reaches this group (see the root layout). */
export default function DoctorLayout() {
  const screenOptions = useTabScreenOptions();

  return (
    <Tabs screenOptions={screenOptions}>
      <Tabs.Screen
        name="today"
        options={{
          title: "Today",
          tabBarLabel: tabLabel("Today"),
          tabBarIcon: tabIcon("today-outline", "today"),
        }}
      />
      <Tabs.Screen
        name="schedule"
        options={{
          title: "Schedule",
          tabBarLabel: tabLabel("Schedule"),
          tabBarIcon: tabIcon("calendar-outline", "calendar"),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: "Profile",
          tabBarLabel: tabLabel("Profile"),
          tabBarIcon: tabIcon("person-circle-outline", "person-circle"),
        }}
      />
    </Tabs>
  );
}
