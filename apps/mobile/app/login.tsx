import { useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  Pressable,
  ActivityIndicator,
} from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useAuth } from "../src/lib/auth";
import { MobileUser, colors, errorText } from "../src/lib/api";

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
      <Text style={styles.title}>Welcome back</Text>
      <Text style={styles.lead}>Patients and doctors sign in here.</Text>
      <TextInput
        style={styles.input}
        autoCapitalize="none"
        keyboardType="email-address"
        placeholder="Email"
        placeholderTextColor="#94a3b8"
        value={email}
        onChangeText={setEmail}
      />
      <TextInput
        style={styles.input}
        secureTextEntry
        placeholder="Password"
        placeholderTextColor="#94a3b8"
        value={password}
        onChangeText={setPassword}
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Pressable style={styles.btn} onPress={submit} disabled={busy}>
        {busy ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.btnText}>Sign in</Text>
        )}
      </Pressable>
      <Pressable onPress={() => router.push(next === "back" ? "/register?next=back" : "/register")}>
        <Text style={styles.link}>New patient? Create an account</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, padding: 20, backgroundColor: colors.bg },
  title: { fontSize: 24, fontWeight: "800", color: colors.navy },
  lead: { marginTop: 6, marginBottom: 18, color: colors.body },
  input: {
    borderWidth: 1,
    borderColor: "#cbd5e1",
    backgroundColor: "#fff",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 10,
    color: colors.navy,
  },
  btn: {
    marginTop: 8,
    backgroundColor: colors.teal,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
  },
  btnText: { color: "#fff", fontWeight: "800" },
  link: {
    marginTop: 18,
    textAlign: "center",
    color: colors.teal,
    fontWeight: "700",
  },
  error: { color: "#b91c1c", marginBottom: 8 },
});
