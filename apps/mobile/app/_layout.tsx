import { useEffect } from "react";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as SplashScreen from "expo-splash-screen";
import { AuthProvider, useAuth } from "../src/lib/auth";
import { BootSplash } from "../src/components/BootSplash";
import { colors } from "../src/lib/api";

SplashScreen.preventAutoHideAsync().catch(() => {});

function RootNavigator() {
  const { loading, user } = useAuth();
  // The signed-in role picks the screens: doctors get their own tab group and
  // never the patient ones, and a patient or a signed-out visitor never gets the
  // doctor ones. The guards also stop a deep link from reaching the wrong side.
  const isDoctor = user?.role === "DOCTOR";

  useEffect(() => {
    if (!loading) {
      SplashScreen.hideAsync().catch(() => {});
    }
  }, [loading]);

  if (loading) {
    return <BootSplash />;
  }

  return (
    <>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.navy },
          headerTintColor: "#fff",
          headerTitleStyle: { fontWeight: "700" },
          contentStyle: { backgroundColor: colors.bg },
        }}
      >
        <Stack.Protected guard={isDoctor}>
          <Stack.Screen name="(doctor)" options={{ headerShown: false }} />
        </Stack.Protected>
        <Stack.Protected guard={!isDoctor}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="book" options={{ title: "Book visit" }} />
          <Stack.Screen name="doctors" options={{ title: "Doctors" }} />
          <Stack.Screen name="plans" options={{ title: "Health plans" }} />
          <Stack.Screen name="doctor/[id]" options={{ title: "Book visit" }} />
        </Stack.Protected>
        <Stack.Screen name="consult/[id]" options={{ title: "Online consultation" }} />
        <Stack.Screen name="login" options={{ title: "Sign in", presentation: "modal" }} />
        <Stack.Screen name="register" options={{ title: "Sign up", presentation: "modal" }} />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <AuthProvider>
      <RootNavigator />
    </AuthProvider>
  );
}
