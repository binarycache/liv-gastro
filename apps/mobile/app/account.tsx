import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useAuth } from "../src/lib/auth";
import { openLegalPage } from "../src/lib/legal";
import { colors } from "../src/lib/theme";
import { EmptyState, Text, card, type IconName } from "../src/components/ui";

type RowProps = {
  label: string;
  icon: IconName;
  /** The mark on the right: a screen inside the app or a page in the browser. */
  trailing: "chevron-forward" | "open-outline";
  onPress: () => void;
  last?: boolean;
  /** A destructive entry: its icon and label are danger red, so the meaning reads before the tap. */
  danger?: boolean;
};

/** One tappable line of the list, at least 52 dp tall. */
function Row({ label, icon, trailing, onPress, last, danger }: RowProps) {
  const tone = danger ? colors.danger : colors.navy;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.row, !last && styles.rowLine, pressed && styles.pressed]}
    >
      <Ionicons name={icon} size={22} color={tone} />
      <Text style={[styles.rowLabel, { color: tone }]}>{label}</Text>
      <Ionicons name={trailing} size={20} color={colors.body} />
    </Pressable>
  );
}

/** The patient's Profile: who is signed in, the legal pages, and Delete account at the bottom. */
export default function AccountScreen() {
  const { user } = useAuth();

  if (!user) {
    return (
      <View style={styles.center}>
        <EmptyState
          icon="person-circle-outline"
          title="Your profile"
          message="Sign in to see your account."
          action={{ label: "Sign in", onPress: () => router.push("/login") }}
        />
      </View>
    );
  }

  // Only a patient can delete the account; the clinic closes staff accounts.
  const isPatient = user.role === "PATIENT";

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <View style={styles.who}>
        <Text style={styles.name} accessibilityRole="header">
          {user.name}
        </Text>
        <Text style={styles.email}>{user.email}</Text>
      </View>

      <View style={styles.list}>
        <Row
          label="Privacy policy"
          icon="shield-checkmark-outline"
          trailing="open-outline"
          onPress={() => openLegalPage("privacy")}
          last={false}
        />
        <Row
          label="Terms"
          icon="document-text-outline"
          trailing="open-outline"
          onPress={() => openLegalPage("terms")}
          last={!isPatient}
        />
        {isPatient ? (
          <Row
            label="Delete account"
            icon="trash-outline"
            trailing="chevron-forward"
            onPress={() => router.push("/delete-account")}
            last
            danger
          />
        ) : null}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, paddingBottom: 40 },
  center: { flex: 1, justifyContent: "center", padding: 20 },
  who: { ...card, marginBottom: 16 },
  name: { fontSize: 22, fontWeight: "800", color: colors.navy },
  email: { marginTop: 4, color: colors.body, fontSize: 15 },
  list: { ...card, padding: 0, overflow: "hidden" },
  row: {
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  rowLine: { borderBottomWidth: 1, borderBottomColor: colors.border },
  rowLabel: { flex: 1, fontSize: 16, fontWeight: "600", color: colors.navy },
  pressed: { backgroundColor: colors.muted },
});
