import type { TextStyle } from "react-native";

/**
 * The app's colours. The brand values come from DESIGN.md and docs/design.md;
 * the tints and state colours are measured for WCAG AA (4.5:1 for text).
 */
export const colors = {
  /** Headings, headers, selected chips and strong text. */
  navy: "#002C5D",
  /**
   * The light brand teal: tints, selected backgrounds and decoration only.
   * It is 2.0:1 on white, too light for text or for a white label; on navy it is fine (6.9:1).
   */
  teal: "#39CABB",
  /** Teal for button fills, teal text and links: 5.2:1 with white, 4.9:1 on the page background. */
  tealDark: "#1A7A6F",
  /** Behind open slots, confirmed visits and section tags (teal text on it: 4.7:1). */
  tealTint: "#E6F7F5",
  tealBorder: "#A7E3DC",
  /** The secondary brand blue: online consultations. */
  blue: "#3978BE",
  /** Blue text on the blue tint: 5.0:1. */
  blueDark: "#3168A5",
  blueTint: "#E8F0FB",
  /** Body copy: 6.2:1 on white. */
  body: "#616161",
  surface: "#FFFFFF",
  muted: "#EEF4F8",
  /** The page background of every screen. */
  bg: "#F4F8FB",
  border: "#E2E8F0",
  borderStrong: "#CBD5E1",
  /** Placeholder text in a field: 4.8:1 on white. */
  placeholder: "#6B7280",
  /** Booked, finished and disabled things: 6.7:1 on its tint. */
  slate: "#475569",
  slateTint: "#EEF2F6",
  danger: "#B91C1C",
  dangerTint: "#FDECEC",
  dangerBorder: "#FCA5A5",
  /** Warnings and visits waiting for the clinic: 5.8:1 on its tint. */
  warning: "#8A5300",
  warningTint: "#FFF4DB",
  warningBorder: "#F3D28B",
  /** The one link colour. */
  link: "#1A7A6F",
};

/** Source Sans 3 (DESIGN.md type), the four weights the app loads. */
export const fonts = {
  regular: "SourceSans3_400Regular",
  semibold: "SourceSans3_600SemiBold",
  bold: "SourceSans3_700Bold",
  extrabold: "SourceSans3_800ExtraBold",
} as const;

// Set by the root layout once Source Sans 3 has loaded. Until then, or when
// loading failed, text keeps the system font and its own weight.
let fontsReady = false;

export function setFontsReady(ready: boolean) {
  fontsReady = ready;
}

export function areFontsReady(): boolean {
  return fontsReady;
}

/** The Source Sans 3 file for a font weight (500 reads as semibold, 900 as extrabold). */
export function fontFor(weight: TextStyle["fontWeight"] | undefined): string {
  switch (String(weight ?? "400")) {
    case "500":
    case "600":
      return fonts.semibold;
    case "700":
    case "bold":
      return fonts.bold;
    case "800":
    case "900":
      return fonts.extrabold;
    default:
      return fonts.regular;
  }
}

/**
 * The one header title style of the stack and tab headers: bold, 20 dp.
 * A custom font family goes with the normal weight, so Android does not thicken the bold file again.
 */
export function headerTitleStyle(): { fontFamily?: string; fontWeight: "normal" | "700"; fontSize: number } {
  return fontsReady
    ? { fontFamily: fonts.bold, fontWeight: "normal", fontSize: 20 }
    : { fontWeight: "700", fontSize: 20 };
}

/** The height of the native stack header on Android (the platform action bar), without the status bar. */
export const ANDROID_HEADER_HEIGHT = 56;

/** The header every stack and tab screen shares: navy, white bold title, no shadow line. */
export function headerOptions() {
  return {
    headerStyle: { backgroundColor: colors.navy },
    headerTintColor: "#FFFFFF",
    headerTitleStyle: headerTitleStyle(),
    headerShadowVisible: false,
  };
}
