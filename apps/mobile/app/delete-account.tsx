import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ApiError } from "../src/lib/api";
import { useAuth } from "../src/lib/auth";
import { colors } from "../src/lib/theme";
import { Button, EmptyState, Notice, Text, TextInput, card, type IconName } from "../src/components/ui";

/** What happens, in the order it happens. */
const STEPS: { icon: IconName; text: string }[] = [
  { icon: "phone-portrait-outline", text: "You are signed out on every device." },
  {
    icon: "calendar-outline",
    text: "Your upcoming visits and unpaid health plan requests are cancelled.",
  },
  {
    icon: "time-outline",
    text: "Your account is erased after 30 days. If you sign in again before then, nothing is erased.",
  },
  {
    icon: "document-text-outline",
    text: "The clinic keeps the records of your visits and health plans for 1 year after the visit or the end of the plan, as medical records. They hold your name, email, phone number and the reason you gave. After that they are deleted.",
  },
];

/** What the screen says for a failed request; the server's own words for a wrong password. */
function failure(e: unknown): { text: string; retry: boolean } {
  if (e instanceof ApiError) {
    if (e.status === 0) return { text: e.message, retry: true };
    if (e.status === 401) return { text: e.message, retry: false };
  }
  return { text: "Something went wrong. Please try again.", retry: false };
}

/** The confirm step: what will happen, the password, and the button that does it. */
export default function DeleteAccountScreen() {
  const { user, deleteAccount } = useAuth();
  const insets = useSafeAreaInsets();
  // Decided once: signing out at the end must not flash the "not available" state.
  const [allowed] = useState(() => user?.role === "PATIENT");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [canRetry, setCanRetry] = useState(false);

  async function submit() {
    if (busy) return;
    // Every account that signs in on the phone has a password, so it is always asked.
    if (!password) {
      setError("Enter your password to confirm.");
      setCanRetry(false);
      return;
    }
    setBusy(true);
    setError("");
    setCanRetry(false);
    try {
      await deleteAccount(password);
    } catch (e) {
      const failed = failure(e);
      setError(failed.text);
      setCanRetry(failed.retry);
      setBusy(false);
      return;
    }
    // Signed out: back to the first screen, where the erase date is shown.
    router.dismissAll();
    router.replace("/");
  }

  if (!allowed) {
    return (
      <View style={styles.center}>
        <EmptyState
          icon="lock-closed-outline"
          title="Not available"
          message="Only patient accounts can be deleted here. The clinic closes staff accounts."
          action={{ label: "Back", onPress: () => router.back() }}
        />
      </View>
    );
  }

  return (
    <ScrollView
      contentContainerStyle={[styles.page, { paddingBottom: 32 + insets.bottom }]}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={styles.title} accessibilityRole="header">
        Delete your account
      </Text>
      <Text style={styles.lead}>Please read what happens before you go on.</Text>

      <View style={styles.steps}>
        {STEPS.map((step) => (
          <View key={step.text} style={styles.step}>
            <Ionicons name={step.icon} size={22} color={colors.navy} style={styles.stepIcon} />
            <Text style={styles.stepText}>{step.text}</Text>
          </View>
        ))}
      </View>

      <Text style={styles.label}>Enter your password to confirm</Text>
      <TextInput
        secureTextEntry
        autoCapitalize="none"
        autoCorrect={false}
        placeholder="Password"
        value={password}
        onChangeText={setPassword}
        editable={!busy}
        accessibilityLabel="Password"
      />
      {error ? (
        <Notice tone="error" style={styles.error}>
          {error}
        </Notice>
      ) : null}
      {canRetry ? (
        <Button label="Retry" variant="secondary" onPress={submit} style={styles.retry} />
      ) : null}
      <Button
        label="Delete my account"
        variant="danger"
        onPress={submit}
        loading={busy}
        style={styles.delete}
      />
      <Button
        label="Keep my account"
        variant="secondary"
        onPress={() => router.back()}
        disabled={busy}
        style={styles.keep}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20 },
  center: { flex: 1, justifyContent: "center", padding: 20 },
  title: { fontSize: 24, fontWeight: "800", color: colors.navy },
  lead: { marginTop: 6, marginBottom: 16, color: colors.body, fontSize: 16, lineHeight: 23 },
  steps: { ...card, gap: 16, marginBottom: 22 },
  step: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  stepIcon: { marginTop: 1 },
  stepText: { flex: 1, color: colors.navy, fontSize: 15, lineHeight: 22 },
  label: { marginBottom: 8, color: colors.navy, fontSize: 15, fontWeight: "700" },
  error: { marginBottom: 12 },
  retry: { marginBottom: 10 },
  delete: { marginTop: 4 },
  keep: { marginTop: 10 },
});
