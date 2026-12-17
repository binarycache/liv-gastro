import { useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  ActivityIndicator,
  Linking,
} from "react-native";
import { api, colors, Plan, formatInr, API_URL } from "../../src/lib/api";
import { useAuth } from "../../src/lib/auth";
import { router } from "expo-router";

export default function PlansScreen() {
  const { token } = useAuth();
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
    <ScrollView contentContainerStyle={styles.page}>
      <Text style={styles.lead}>
        Preventive checkups and vaccination coverage for the year ahead.
      </Text>
      {loading && <ActivityIndicator color={colors.teal} />}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {plans.map((p) => (
        <View key={p.id} style={styles.card}>
          <Text style={styles.name}>{p.name}</Text>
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
          <Pressable
            style={styles.btn}
            onPress={() => {
              if (!token) {
                router.push("/login");
                return;
              }
              Linking.openURL(`${API_URL}/subscriptions`);
            }}
          >
            <Text style={styles.btnText}>
              {token ? "Subscribe on web" : "Sign in to subscribe"}
            </Text>
          </Pressable>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, paddingBottom: 40, gap: 14 },
  lead: { color: colors.body, textAlign: "center", marginBottom: 6 },
  card: {
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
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
  feature: { marginTop: 8, color: colors.body },
  btn: {
    marginTop: 16,
    backgroundColor: colors.teal,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
  },
  btnText: { color: "#fff", fontWeight: "700" },
  error: { color: "#b91c1c" },
});
