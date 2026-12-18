import { useEffect, useState } from "react";
import { View, StyleSheet, ScrollView, ActivityIndicator, Linking } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api, Plan, formatInr, API_URL } from "../src/lib/api";
import { useAuth } from "../src/lib/auth";
import { colors } from "../src/lib/theme";
import { Button, Text, card } from "../src/components/ui";
import { router } from "expo-router";

export default function PlansScreen() {
  const { token } = useAuth();
  const insets = useSafeAreaInsets();
  const [plans, setPlans] = useState<Plan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    api
      .plans()
      .then(setPlans)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  return (
    <ScrollView contentContainerStyle={[styles.page, { paddingBottom: 40 + insets.bottom }]}>
      <Text style={styles.lead}>
        Preventive checkups and vaccination coverage for the year ahead.
      </Text>
      {loading && <ActivityIndicator color={colors.tealDark} />}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {plans.map((p) => (
        <View key={p.id} style={styles.card}>
          <Text style={styles.name} accessibilityRole="header">
            {p.name}
          </Text>
          <Text style={styles.desc}>{p.description}</Text>
          <Text style={styles.price}>
            {formatInr(p.price)}
            <Text style={styles.per}> /year</Text>
          </Text>
          {p.features.slice(0, 4).map((f) => (
            <Text key={f} style={styles.feature}>
              • {f}
            </Text>
          ))}
          <Button
            label={token ? "Subscribe on web" : "Sign in to subscribe"}
            onPress={() => {
              if (!token) {
                router.push("/login");
                return;
              }
              Linking.openURL(`${API_URL}/subscriptions`);
            }}
            style={styles.btn}
          />
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, gap: 14 },
  lead: { color: colors.body, textAlign: "center", marginBottom: 6, fontSize: 16, lineHeight: 23 },
  card: { ...card, padding: 18 },
  name: { fontSize: 17, fontWeight: "800", color: colors.navy, textAlign: "center" },
  desc: { marginTop: 6, color: colors.body, textAlign: "center", lineHeight: 20 },
  price: {
    marginTop: 14,
    fontSize: 28,
    fontWeight: "800",
    color: colors.navy,
    textAlign: "center",
  },
  per: { fontSize: 14, fontWeight: "500", color: colors.body },
  feature: { marginTop: 8, color: colors.body, fontSize: 15 },
  btn: { marginTop: 16 },
  error: { color: colors.danger },
});
