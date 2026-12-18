import { useEffect, useMemo } from "react";
import { DefaultTheme, Stack, ThemeProvider, type Theme } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as SplashScreen from "expo-splash-screen";
// One file per weight, so only the four weights the app uses are bundled.
import { useFonts } from "@expo-google-fonts/source-sans-3/useFonts";
import { SourceSans3_400Regular } from "@expo-google-fonts/source-sans-3/400Regular";
import { SourceSans3_600SemiBold } from "@expo-google-fonts/source-sans-3/600SemiBold";
import { SourceSans3_700Bold } from "@expo-google-fonts/source-sans-3/700Bold";
import { SourceSans3_800ExtraBold } from "@expo-google-fonts/source-sans-3/800ExtraBold";
import { AuthProvider, useAuth } from "../src/lib/auth";
import { BootSplash } from "../src/components/BootSplash";
import { AccountNoticeSheet } from "../src/components/AccountNotice";
import { areFontsReady, colors, fonts, headerOptions, setFontsReady } from "../src/lib/theme";

SplashScreen.preventAutoHideAsync().catch(() => {});

const FONT_FILES = {
  [fonts.regular]: SourceSans3_400Regular,
  [fonts.semibold]: SourceSans3_600SemiBold,
  [fonts.bold]: SourceSans3_700Bold,
  [fonts.extrabold]: SourceSans3_800ExtraBold,
};

/** The navigation theme: the app's page background, colours and type on every screen. */
function navTheme(): Theme {
  return {
    ...DefaultTheme,
    colors: {
      ...DefaultTheme.colors,
      primary: colors.tealDark,
      background: colors.bg,
      card: colors.surface,
      text: colors.navy,
      border: colors.border,
    },
    fonts: areFontsReady()
      ? {
          regular: { fontFamily: fonts.regular, fontWeight: "normal" },
          medium: { fontFamily: fonts.semibold, fontWeight: "normal" },
          bold: { fontFamily: fonts.bold, fontWeight: "normal" },
          heavy: { fontFamily: fonts.extrabold, fontWeight: "normal" },
        }
      : DefaultTheme.fonts,
  };
}

function RootNavigator({ fontsSettled }: { fontsSettled: boolean }) {
  const { loading, user } = useAuth();
  // The signed-in role picks the screens: doctors get their own tab group and
  // never the patient ones, and a patient or a signed-out visitor never gets the
  // doctor ones. The guards also stop a deep link from reaching the wrong side.
  const isDoctor = user?.role === "DOCTOR";
  // Built once the type is settled, so the screens do not redraw on every render.
  const theme = useMemo(() => navTheme(), [fontsSettled]);
  const screenOptions = useMemo(
    () => ({ ...headerOptions(), contentStyle: { backgroundColor: colors.bg } }),
    [fontsSettled]
  );

  useEffect(() => {
    if (!loading) {
      SplashScreen.hideAsync().catch(() => {});
    }
  }, [loading]);

  // The app's own splash stays up until the account and the type are ready, so
  // no screen draws first in the system font.
  if (loading || !fontsSettled) {
    return <BootSplash />;
  }

  return (
    <ThemeProvider value={theme}>
      <StatusBar style="light" />
      <Stack screenOptions={screenOptions}>
        <Stack.Protected guard={isDoctor}>
          <Stack.Screen name="(doctor)" options={{ headerShown: false }} />
        </Stack.Protected>
        <Stack.Protected guard={!isDoctor}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="book" options={{ title: "Book visit" }} />
          <Stack.Screen name="doctors" options={{ title: "Doctors" }} />
          <Stack.Screen name="plans" options={{ title: "Health plans" }} />
          <Stack.Screen name="doctor/[id]" options={{ title: "Doctor" }} />
          <Stack.Screen name="account" options={{ title: "Profile" }} />
          <Stack.Screen name="delete-account" options={{ title: "Delete account" }} />
        </Stack.Protected>
        <Stack.Screen name="consult/[id]" options={{ title: "Online consultation" }} />
        <Stack.Screen name="login" options={{ title: "Sign in", presentation: "modal" }} />
        <Stack.Screen name="register" options={{ title: "Sign up", presentation: "modal" }} />
      </Stack>
      <AccountNoticeSheet />
    </ThemeProvider>
  );
}

export default function RootLayout() {
  // Source Sans 3 (DESIGN.md type). If it fails to load, the app goes on in the system font.
  const [fontsLoaded, fontError] = useFonts(FONT_FILES);
  setFontsReady(fontsLoaded);

  return (
    <AuthProvider>
      <RootNavigator fontsSettled={fontsLoaded || !!fontError} />
    </AuthProvider>
  );
}
