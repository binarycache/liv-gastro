import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useFocusEffect } from "expo-router";
import { api, colors, errorText, Me } from "../../src/lib/api";
import { useAuth } from "../../src/lib/auth";

/** The shortest password the server accepts. */
const MIN_PASSWORD = 8;

export default function ProfileScreen() {
  const { token, user, logout, replaceToken } = useAuth();
  const [me, setMe] = useState<Me | null>(null);
  const [sections, setSections] = useState<string[]>([]);
  const [error, setError] = useState("");

  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [saving, setSaving] = useState(false);
  const [passwordError, setPasswordError] = useState("");
  const [passwordDone, setPasswordDone] = useState(false);

  const load = useCallback(async () => {
    if (!token) return;
    setError("");
    try {
      const [mine, departments] = await Promise.all([api.me(token), api.departments()]);
      setMe(mine);
      setSections(
        departments
          .filter((d) => d.doctors.some((doc) => doc.id === mine.doctorId))
          .map((d) => d.name)
      );
    } catch (e) {
      setError(errorText(e, "Could not load your profile."));
    }
  }, [token]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  async function changePassword() {
    if (!token) return;
    setPasswordDone(false);
    if (!current) {
      setPasswordError("Enter your current password.");
      return;
    }
    if (next.length < MIN_PASSWORD) {
      setPasswordError(`The new password must be at least ${MIN_PASSWORD} characters.`);
      return;
    }
    if (next !== again) {
      setPasswordError("The two new passwords are not the same.");
      return;
    }
    setSaving(true);
    setPasswordError("");
    try {
      const changed = await api.changePassword(token, current, next);
      // The server ended every older sign-in; keep this one with the fresh token.
      if (changed.token) await replaceToken(changed.token);
      setCurrent("");
      setNext("");
      setAgain("");
      setPasswordDone(true);
    } catch (e) {
      setPasswordError(errorText(e, "The password could not be changed."));
    } finally {
      setSaving(false);
    }
  }

  const doctor = me?.doctor;

  return (
    <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
      <View style={styles.card}>
        <Text style={styles.name}>{me?.name ?? user?.name}</Text>
        <Text style={styles.meta}>{me?.email ?? user?.email}</Text>
        {doctor?.specialty ? <Text style={styles.meta}>{doctor.specialty}</Text> : null}
        {doctor?.qualifications ? <Text style={styles.meta}>{doctor.qualifications}</Text> : null}
        {doctor?.registrationNumber ? (
          <Text style={styles.meta}>Registration no. {doctor.registrationNumber}</Text>
        ) : null}
        <Text style={styles.label}>Sections</Text>
        {sections.length > 0 ? (
          <View style={styles.wrap}>
            {sections.map((s) => (
              <View key={s} style={styles.tag}>
                <Text style={styles.tagText}>{s}</Text>
              </View>
            ))}
          </View>
        ) : (
          <Text style={styles.meta}>{me ? "Not listed in a section yet." : "Loading..."}</Text>
        )}
        {error ? <Text style={styles.error}>{error}</Text> : null}
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Change password</Text>
        <TextInput
          style={styles.input}
          secureTextEntry
          autoCapitalize="none"
          placeholder="Current password"
          placeholderTextColor="#94a3b8"
          value={current}
          onChangeText={setCurrent}
        />
        <TextInput
          style={styles.input}
          secureTextEntry
          autoCapitalize="none"
          placeholder="New password (min 8)"
          placeholderTextColor="#94a3b8"
          value={next}
          onChangeText={setNext}
        />
        <TextInput
          style={styles.input}
          secureTextEntry
          autoCapitalize="none"
          placeholder="New password again"
          placeholderTextColor="#94a3b8"
          value={again}
          onChangeText={setAgain}
        />
        {passwordError ? <Text style={styles.error}>{passwordError}</Text> : null}
        {passwordDone ? <Text style={styles.done}>Your password has been changed.</Text> : null}
        <Pressable style={[styles.btn, saving && styles.btnDisabled]} disabled={saving} onPress={changePassword}>
          {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Change password</Text>}
        </Pressable>
      </View>

      <Pressable style={styles.signOut} onPress={logout}>
        <Text style={styles.signOutText}>Sign out</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, paddingBottom: 40 },
  card: {
    backgroundColor: "#fff",
    borderRadius: 14,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  name: { fontSize: 20, fontWeight: "800", color: colors.navy },
  cardTitle: { fontSize: 16, fontWeight: "800", color: colors.navy, marginBottom: 10 },
  meta: { marginTop: 4, color: colors.body },
  label: { marginTop: 14, marginBottom: 6, color: colors.body, fontSize: 12, fontWeight: "700" },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  tag: { backgroundColor: "#d5f7f1", borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5 },
  tagText: { color: "#1a7670", fontWeight: "700", fontSize: 12 },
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
    marginTop: 4,
    backgroundColor: colors.teal,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: "center",
  },
  btnDisabled: { opacity: 0.5 },
  btnText: { color: "#fff", fontWeight: "700" },
  error: { color: "#b91c1c", marginBottom: 8, marginTop: 4 },
  done: { color: "#1a7670", fontWeight: "700", marginBottom: 8 },
  signOut: {
    borderWidth: 1,
    borderColor: "#fca5a5",
    backgroundColor: "#fff",
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: "center",
  },
  signOutText: { color: "#b91c1c", fontWeight: "700" },
});
