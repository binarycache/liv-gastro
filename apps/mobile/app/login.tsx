import { useEffect, useState } from "react";
import { View, StyleSheet } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useAuth } from "../src/lib/auth";
import { MobileUser, errorText } from "../src/lib/api";
import { colors } from "../src/lib/theme";
import { Button, Text, TextInput } from "../src/components/ui";
import { LegalAgreement } from "../src/components/LegalAgreement";

export default function LoginScreen() {
  const { login, user } = useAuth();
  const { next } = useLocalSearchParams<{ next?: string }>();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [signedIn, setSignedIn] = useState<MobileUser | null>(null);

  // Leave once the app has taken the new sign-in: the screens a person may open
  // depend on the role, and a doctor's tabs only exist after the sign-in is stored.
  useEffect(() => {
    if (!signedIn || user?.id !== signedIn.id) return;
    if (signedIn.role === "DOCTOR") {
      router.replace("/today");
    } else if (next === "back" && router.canGoBack()) {
      // A screen that sent the patient here (the booking flow) keeps its
      // choices underneath: closing the modal returns to them.
      router.back();
    } else {
      router.replace("/appointments");
    }
  }, [signedIn, user, next]);

  async function submit() {
    setBusy(true);
    setError("");
    try {
      setSignedIn(await login(email.trim(), password));
    } catch (e) {
      setError(errorText(e, "Login failed"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.page}>
      <Text style={styles.title} accessibilityRole="header">
        Welcome back
      </Text>
      <Text style={styles.lead}>Patients and doctors sign in here.</Text>
      <TextInput
        autoCapitalize="none"
        keyboardType="email-address"
        placeholder="Email"
        value={email}
        onChangeText={setEmail}
      />
      <TextInput
        secureTextEntry
        placeholder="Password"
        value={password}
        onChangeText={setPassword}
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Button label="Sign in" onPress={submit} loading={busy} style={styles.btn} />
      <LegalAgreement style={styles.legal} />
      <Button
        label="New patient? Create an account"
        variant="link"
        onPress={() => router.push(next === "back" ? "/register?next=back" : "/register")}
        style={styles.link}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, padding: 20, backgroundColor: colors.bg },
  title: { fontSize: 24, fontWeight: "800", color: colors.navy },
  lead: { marginTop: 6, marginBottom: 18, color: colors.body, fontSize: 16 },
  btn: { marginTop: 8 },
  link: { marginTop: 10 },
  legal: { marginTop: 12 },
  error: { color: colors.danger, marginBottom: 8 },
});
