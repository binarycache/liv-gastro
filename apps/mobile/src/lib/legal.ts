import { Linking } from "react-native";
import * as WebBrowser from "expo-web-browser";
import { API_URL } from "./api";

/** The two legal pages of the website; the app opens them in the phone's browser. */
export type LegalPage = "privacy" | "terms";

/** The page's address on the same server the app talks to (the apiUrl of the app config). */
export function legalUrl(page: LegalPage): string {
  return `${API_URL}/${page}`;
}

/** Open the privacy policy or the terms. A phone with no browser to open it just stays where it is. */
export async function openLegalPage(page: LegalPage): Promise<void> {
  const url = legalUrl(page);
  try {
    await WebBrowser.openBrowserAsync(url);
  } catch {
    await Linking.openURL(url).catch(() => {});
  }
}
