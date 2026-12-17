import { useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  ActivityIndicator,
  TextInput,
  Alert,
  Image,
} from "react-native";
import { useLocalSearchParams, router } from "expo-router";
import { api, colors, Doctor, Slot, formatInr } from "../../src/lib/api";
import { useAuth } from "../../src/lib/auth";
import { doctorImageSource } from "../../src/lib/doctor-images";

export default function DoctorDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { token } = useAuth();
  const [doctor, setDoctor] = useState<Doctor | null>(null);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [phone, setPhone] = useState("");
  const [reason, setReason] = useState("");
  const [loading, setLoading] = useState(true);
  const [booking, setBooking] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!id) return;
    Promise.all([api.doctor(id), api.slots(id)])
      .then(([d, s]) => {
        setDoctor(d);
        setSlots(s);
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [id]);

  async function book() {
    if (!token) {
      router.push("/login");
      return;
    }
    if (!selected || !id) {
      Alert.alert("Pick a slot", "Choose an open time first.");
      return;
    }
    setBooking(true);
    setError("");
    try {
      await api.book(token, {
        doctorId: id,
        slotId: selected,
        patientPhone: phone,
        reason,
      });
      Alert.alert("Booked", "Your appointment is confirmed.", [
        { text: "OK", onPress: () => router.replace("/appointments") },
      ]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Booking failed");
    } finally {
      setBooking(false);
    }
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.teal} />
      </View>
    );
  }

  if (!doctor) {
    return (
      <View style={styles.center}>
        <Text style={styles.error}>{error || "Doctor not found"}</Text>
      </View>
    );
  }

  const photo = doctorImageSource(doctor);

  return (
    <ScrollView contentContainerStyle={styles.page}>
      {photo ? <Image source={photo} style={styles.photo} /> : null}
      <Text style={styles.name}>{doctor.name}</Text>
      <Text style={styles.specialty}>{doctor.specialty}</Text>
      <Text style={styles.bio}>{doctor.bio}</Text>
      <Text style={styles.fee}>{formatInr(doctor.fee)} / visit</Text>

      <Text style={styles.section}>Open slots</Text>
      {slots.length === 0 ? (
        <Text style={styles.muted}>No open slots right now. Check back soon.</Text>
      ) : (
        <View style={styles.slotWrap}>
          {slots.map((s) => {
            const active = selected === s.id;
            return (
              <Pressable
                key={s.id}
                onPress={() => setSelected(s.id)}
                style={[styles.slot, active && styles.slotActive]}
              >
                <Text style={[styles.slotText, active && styles.slotTextActive]}>
                  {s.date} · {s.time}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}

      <Text style={styles.section}>Your details</Text>
      <TextInput
        style={styles.input}
        placeholder="Phone (optional)"
        placeholderTextColor="#94a3b8"
        value={phone}
        onChangeText={setPhone}
        keyboardType="phone-pad"
      />
      <TextInput
        style={[styles.input, styles.area]}
        placeholder="Reason for visit"
        placeholderTextColor="#94a3b8"
        value={reason}
        onChangeText={setReason}
        multiline
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Pressable style={styles.btn} onPress={book} disabled={booking}>
        <Text style={styles.btnText}>
          {booking ? "Booking…" : token ? "Confirm booking" : "Sign in to book"}
        </Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, paddingBottom: 40 },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  photo: {
    width: "100%",
    height: 220,
    borderRadius: 16,
    marginBottom: 16,
    backgroundColor: colors.muted,
  },
  name: { fontSize: 22, fontWeight: "800", color: colors.navy },
  specialty: { marginTop: 4, color: colors.teal, fontWeight: "700" },
  bio: { marginTop: 12, color: colors.body, lineHeight: 22 },
  fee: { marginTop: 14, fontSize: 24, fontWeight: "800", color: colors.navy },
  section: {
    marginTop: 22,
    marginBottom: 10,
    fontSize: 16,
    fontWeight: "800",
    color: colors.navy,
  },
  muted: { color: colors.body },
  slotWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  slot: {
    borderWidth: 1,
    borderColor: "#cbd5e1",
    backgroundColor: "#fff",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  slotActive: { backgroundColor: colors.teal, borderColor: colors.teal },
  slotText: { color: colors.navy, fontWeight: "600", fontSize: 13 },
  slotTextActive: { color: "#fff" },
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
  area: { minHeight: 88, textAlignVertical: "top" },
  btn: {
    marginTop: 8,
    backgroundColor: colors.teal,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
  },
  btnText: { color: "#fff", fontWeight: "800" },
  error: { color: "#b91c1c", marginBottom: 8 },
});
