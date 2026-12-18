import { useCallback, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { api, errorText, Me } from "../../src/lib/api";
import { useAuth } from "../../src/lib/auth";
import { colors } from "../../src/lib/theme";
import { Button, Notice, Tag, Text, TextInput, card } from "../../src/components/ui";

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
          .map((d) => d.shortName || d.name)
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
        <Text style={styles.name} accessibilityRole="header">
          {me?.name ?? user?.name}
        </Text>
        <Text style={styles.meta}>{me?.email ?? user?.email}</Text>
        {doctor?.specialty ? <Text style={styles.specialty}>{doctor.specialty}</Text> : null}
        {doctor?.qualifications ? <Text style={styles.meta}>{doctor.qualifications}</Text> : null}
        {doctor?.registrationNumber ? (
          <Text style={styles.meta}>Registration no. {doctor.registrationNumber}</Text>
        ) : null}
        <Text style={styles.label}>Sections</Text>
        {sections.length > 0 ? (
          <View style={styles.wrap}>
            {sections.map((s) => (
              <Tag key={s} label={s} />
            ))}
          </View>
        ) : (
          <Text style={styles.meta}>{me ? "Not listed in a section yet." : "Loading..."}</Text>
        )}
        {error ? <Text style={styles.error}>{error}</Text> : null}
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle} accessibilityRole="header">
          Change password
        </Text>
        <TextInput
          secureTextEntry
          autoCapitalize="none"
          placeholder="Current password"
          value={current}
          onChangeText={setCurrent}
        />
        <TextInput
          secureTextEntry
          autoCapitalize="none"
          placeholder="New password (min 8)"
          value={next}
          onChangeText={setNext}
        />
        <TextInput
          secureTextEntry
          autoCapitalize="none"
          placeholder="New password again"
          value={again}
          onChangeText={setAgain}
        />
        {passwordError ? <Text style={styles.error}>{passwordError}</Text> : null}
        {passwordDone ? (
          <Notice tone="success" style={styles.done}>
            Your password has been changed.
          </Notice>
        ) : null}
        <Button label="Change password" onPress={changePassword} loading={saving} style={styles.btn} />
      </View>

      <Button label="Sign out" variant="dangerOutline" onPress={logout} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, paddingBottom: 40 },
  card: { ...card, marginBottom: 12 },
  name: { fontSize: 22, fontWeight: "800", color: colors.navy },
  cardTitle: { fontSize: 18, fontWeight: "800", color: colors.navy, marginBottom: 12 },
  meta: { marginTop: 4, color: colors.body, fontSize: 15, lineHeight: 21 },
  specialty: { marginTop: 6, color: colors.tealDark, fontSize: 15, fontWeight: "700" },
  label: { marginTop: 16, marginBottom: 8, color: colors.body, fontSize: 13, fontWeight: "700" },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  btn: { marginTop: 4 },
  error: { color: colors.danger, marginBottom: 8, marginTop: 4 },
  done: { marginBottom: 10 },
});
