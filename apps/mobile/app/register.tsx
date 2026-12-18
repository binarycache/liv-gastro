import { useState } from "react";
import { StyleSheet, ScrollView } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "../src/lib/auth";
import { errorText } from "../src/lib/api";
import { colors } from "../src/lib/theme";
import { Button, Text, TextInput } from "../src/components/ui";
import { LegalAgreement } from "../src/components/LegalAgreement";

export default function RegisterScreen() {
  const { register } = useAuth();
  const insets = useSafeAreaInsets();
  const { next } = useLocalSearchParams<{ next?: string }>();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit() {
    setBusy(true);
    setError("");
    try {
      await register({
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim() || undefined,
        password,
      });
      if (next === "back" && router.canGoBack()) {
        // Sign-in and sign-up are stacked modals above the booking screen:
        // close both to land back on the choices the patient made.
        router.dismiss(2);
      } else {
        router.replace("/appointments");
      }
    } catch (e) {
      setError(errorText(e, "Sign up failed"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScrollView
      contentContainerStyle={[styles.page, { paddingBottom: 40 + insets.bottom }]}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={styles.title} accessibilityRole="header">
        Create your account
      </Text>
      <Text style={styles.lead}>Patients can book appointments and join health plans.</Text>
      <TextInput placeholder="Full name" value={name} onChangeText={setName} />
      <TextInput
        autoCapitalize="none"
        keyboardType="email-address"
        placeholder="Email"
        value={email}
        onChangeText={setEmail}
      />
      <TextInput
        keyboardType="phone-pad"
        placeholder="Phone (optional)"
        value={phone}
        onChangeText={setPhone}
      />
      <TextInput
        secureTextEntry
        placeholder="Password (min 6)"
        value={password}
        onChangeText={setPassword}
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Button label="Create account" onPress={submit} loading={busy} style={styles.btn} />
      <LegalAgreement style={styles.legal} />
      <Button
        label="Already have an account? Sign in"
        variant="link"
        onPress={() => router.back()}
        style={styles.link}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, backgroundColor: colors.bg, flexGrow: 1 },
  title: { fontSize: 24, fontWeight: "800", color: colors.navy },
  lead: { marginTop: 6, marginBottom: 18, color: colors.body, fontSize: 16 },
  btn: { marginTop: 8 },
  link: { marginTop: 10 },
  legal: { marginTop: 12 },
  error: { color: colors.danger, marginBottom: 8 },
});
