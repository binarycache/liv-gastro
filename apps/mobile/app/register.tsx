import { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  Pressable,
  ActivityIndicator,
  ScrollView,
} from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useAuth } from "../src/lib/auth";
import { colors, errorText } from "../src/lib/api";

export default function RegisterScreen() {
  const { register } = useAuth();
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
    <ScrollView contentContainerStyle={styles.page}>
      <Text style={styles.title}>Create your account</Text>
      <Text style={styles.lead}>Patients can book appointments and join health plans.</Text>
      <TextInput
        style={styles.input}
        placeholder="Full name"
        placeholderTextColor="#94a3b8"
        value={name}
        onChangeText={setName}
      />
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
        keyboardType="phone-pad"
        placeholder="Phone (optional)"
        placeholderTextColor="#94a3b8"
        value={phone}
        onChangeText={setPhone}
      />
      <TextInput
        style={styles.input}
        secureTextEntry
        placeholder="Password (min 6)"
        placeholderTextColor="#94a3b8"
        value={password}
        onChangeText={setPassword}
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Pressable style={styles.btn} onPress={submit} disabled={busy}>
        {busy ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.btnText}>Create account</Text>
        )}
      </Pressable>
      <Pressable onPress={() => router.back()}>
        <Text style={styles.link}>Already have an account? Sign in</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, paddingBottom: 40, backgroundColor: colors.bg, flexGrow: 1 },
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
