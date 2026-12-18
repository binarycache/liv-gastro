import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import {
  api,
  colors,
  Department,
  Doctor,
  Slot,
  errorText,
  formatInr,
  isConflict,
} from "../src/lib/api";
import { useAuth } from "../src/lib/auth";
import { SlotPicker } from "../src/components/SlotPicker";
import { formatDayLabel, formatTimeLabel } from "../src/lib/slot-format";
import { PHONE_HELP, REASON_MAX_LENGTH, cleanPhone } from "../src/lib/validate";

type Mode = "clinic" | "video";

/** The consent an online consultation needs, in the patient's words. */
const CONSENT_TEXT =
  "I agree to an online consultation. The doctor may ask me to visit the clinic if needed.";

/** Read the mode param, defaulting to a clinic visit. */
function readMode(value: string | undefined): Mode {
  return value === "video" ? "video" : "clinic";
}

/** The doctors and sections as one load, tagged with the request it answers. */
type DoctorsLoad = {
  key: string;
  error: string;
  departments: Department[];
  doctors: Doctor[];
};

/** One doctor's free times, tagged with the request it answers. */
type SlotsLoad = { key: string; error: string; slots: Slot[] };

export default function BookScreen() {
  const params = useLocalSearchParams<{
    department?: string;
    doctor?: string;
    mode?: string;
  }>();
  const { token } = useAuth();

  const [doctorsLoad, setDoctorsLoad] = useState<DoctorsLoad | null>(null);
  const [doctorsTry, setDoctorsTry] = useState(0);
  const [chosenMode, setMode] = useState<Mode>(readMode(params.mode));
  const [doctorId, setDoctorId] = useState<string | null>(params.doctor ?? null);

  const [slotsLoad, setSlotsLoad] = useState<SlotsLoad | null>(null);
  const [slotsTry, setSlotsTry] = useState(0);
  // The chosen time, kept with the doctor it belongs to, so changing the
  // doctor drops it without an effect that writes state.
  const [chosen, setChosen] = useState<{ doctorId: string; slot: Slot } | null>(null);

  const [reason, setReason] = useState("");
  const [phone, setPhone] = useState("");
  const [consent, setConsent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const departmentId = params.department ?? "";
  const doctorsKey = `${departmentId}#${doctorsTry}`;
  const doctorsLoading = !doctorsLoad || doctorsLoad.key !== doctorsKey;
  const doctors = doctorsLoad?.doctors ?? [];
  // Online consultations need the video settings on the server. Unknown (the
  // sections did not load) is treated as set up; the server decides at Join.
  const videoOff = (doctorsLoad?.departments ?? []).some((d) => d.videoEnabled === false);
  const mode: Mode = videoOff ? "clinic" : chosenMode;
  const doctorsError = doctorsLoading ? "" : doctorsLoad?.error ?? "";

  const department = useMemo(
    () => (doctorsLoad?.departments ?? []).find((d) => d.id === departmentId) ?? null,
    [doctorsLoad, departmentId]
  );

  // The section's doctors when the section is known, otherwise every doctor.
  useEffect(() => {
    let live = true;
    Promise.all([api.departments(), api.doctors()])
      .then(([sections, all]) => {
        if (!live) return;
        const section = sections.find((d) => d.id === departmentId);
        const list = section ? section.doctors : all;
        setDoctorsLoad({ key: doctorsKey, error: "", departments: sections, doctors: list });
        setDoctorId((current) =>
          current && list.some((d) => d.id === current) ? current : list[0]?.id ?? null
        );
      })
      .catch((e) => {
        if (!live) return;
        setDoctorsLoad({
          key: doctorsKey,
          error: errorText(e, "Could not load the doctors."),
          departments: [],
          doctors: [],
        });
      });
    return () => {
      live = false;
    };
  }, [departmentId, doctorsKey]);

  // The phone the clinic already has for this patient: from their account, or
  // from their last booking when the account has none.
  useEffect(() => {
    if (!token) return;
    let live = true;
    Promise.all([
      api.me(token).catch(() => null),
      api.appointments(token).catch(() => []),
    ]).then(([me, items]) => {
      if (!live) return;
      const known =
        me?.phone || items.find((a) => a.patientPhone)?.patientPhone || "";
      if (known) setPhone((current) => current || known);
    });
    return () => {
      live = false;
    };
  }, [token]);

  const slotsKey = `${doctorId ?? ""}#${slotsTry}`;
  const slotsLoading = !!doctorId && (!slotsLoad || slotsLoad.key !== slotsKey);
  const slots = slotsLoad?.key === slotsKey ? slotsLoad.slots : [];
  const slotsError = slotsLoading ? "" : slotsLoad?.error ?? "";

  useEffect(() => {
    if (!doctorId) return;
    let live = true;
    api
      .slots(doctorId)
      .then((list) => {
        if (live) setSlotsLoad({ key: slotsKey, error: "", slots: list });
      })
      .catch((e) => {
        if (live) {
          setSlotsLoad({
            key: slotsKey,
            error: errorText(e, "Could not load the open times."),
            slots: [],
          });
        }
      });
    return () => {
      live = false;
    };
  }, [doctorId, slotsKey]);

  const reloadSlots = useCallback(() => setSlotsTry((n) => n + 1), []);

  const doctor = doctors.find((d) => d.id === doctorId) ?? null;
  const slot = chosen && chosen.doctorId === doctorId ? chosen.slot : null;
  const needsConsent = mode === "video";
  const consentMissing = needsConsent && !consent;
  const canBook = !!doctorId && !!slot && !submitting && !consentMissing;

  async function confirm() {
    if (!token) {
      // The choices stay on this screen: the sign-in screen is a modal above it.
      router.push("/login?next=back");
      return;
    }
    if (!doctorId || !slot) {
      Alert.alert("Pick a time", "Choose an open time first.");
      return;
    }
    if (needsConsent && !consent) {
      Alert.alert(
        "Consent needed",
        "Please tick the box to agree to an online consultation."
      );
      return;
    }
    const cleanedPhone = cleanPhone(phone);
    if (cleanedPhone === null) {
      setError(PHONE_HELP);
      return;
    }
    if (reason.trim().length > REASON_MAX_LENGTH) {
      setError(`The reason can be at most ${REASON_MAX_LENGTH} characters.`);
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      const booked = await api.book(token, {
        doctorId,
        slotId: slot.id,
        departmentId: departmentId || null,
        mode,
        consent: needsConsent ? consent : undefined,
        reason: reason.trim(),
        patientPhone: cleanedPhone,
      });
      // Say what the server answered: a visit the clinic still has to confirm is not "booked".
      const confirmed = booked.status === "confirmed";
      Alert.alert(
        confirmed ? "Booked" : "Request sent",
        confirmed
          ? "Your appointment is confirmed."
          : "Request sent. The clinic will confirm your visit.",
        [{ text: "OK", onPress: () => router.replace("/appointments") }]
      );
    } catch (e) {
      if (isConflict(e)) {
        setChosen(null);
        setError("That time was just taken. Please pick another.");
        reloadSlots();
      } else {
        setError(errorText(e, "The booking did not go through. Please try again."));
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
      <Text style={styles.title}>Book your visit</Text>
      {department ? (
        <Text style={styles.lead}>In {department.name}</Text>
      ) : (
        <Text style={styles.lead}>Choose a doctor, a day and a free time.</Text>
      )}

      <Text style={styles.step}>1. Visit type</Text>
      <View style={styles.modeRow}>
        <Pressable
          onPress={() => setMode("clinic")}
          style={[styles.mode, mode === "clinic" && styles.modeActive]}
        >
          <Ionicons
            name="business-outline"
            size={18}
            color={mode === "clinic" ? "#fff" : colors.navy}
          />
          <Text style={[styles.modeText, mode === "clinic" && styles.modeTextActive]}>
            Clinic visit
          </Text>
        </Pressable>
        <Pressable
          onPress={() => setMode("video")}
          disabled={videoOff}
          style={[styles.mode, mode === "video" && styles.modeActive, videoOff && styles.modeOff]}
        >
          <Ionicons
            name="videocam-outline"
            size={18}
            color={mode === "video" ? "#fff" : colors.navy}
          />
          <Text style={[styles.modeText, mode === "video" && styles.modeTextActive]}>
            Online consultation
          </Text>
        </Pressable>
      </View>
      {videoOff ? (
        <Text style={styles.hint}>
          Online consultations are not set up yet. Please book a clinic visit for now.
        </Text>
      ) : null}

      <Text style={styles.step}>2. Doctor</Text>
      {doctorsLoading ? (
        <ActivityIndicator color={colors.teal} />
      ) : doctorsError ? (
        <View style={styles.state}>
          <Text style={styles.error}>{doctorsError}</Text>
          <Pressable style={styles.retry} onPress={() => setDoctorsTry((n) => n + 1)}>
            <Text style={styles.retryText}>Try again</Text>
          </Pressable>
        </View>
      ) : doctors.length === 0 ? (
        <Text style={styles.muted}>No doctor is listed for this section yet.</Text>
      ) : (
        doctors.map((d) => {
          const active = d.id === doctorId;
          return (
            <Pressable
              key={d.id}
              onPress={() => setDoctorId(d.id)}
              style={[styles.doctor, active && styles.doctorActive]}
            >
              <View style={styles.doctorBody}>
                <Text style={styles.doctorName}>{d.name}</Text>
                <Text style={styles.doctorMeta}>{d.specialty}</Text>
                <Text style={styles.doctorFee}>{formatInr(d.fee)} / visit</Text>
              </View>
              {active ? (
                <Ionicons name="checkmark-circle" size={22} color={colors.teal} />
              ) : null}
            </Pressable>
          );
        })
      )}

      <Text style={styles.step}>3. Date and time</Text>
      {doctorId ? (
        <SlotPicker
          slots={slots}
          loading={slotsLoading}
          error={slotsError}
          selectedSlotId={slot?.id ?? null}
          onSelect={(picked) => setChosen({ doctorId, slot: picked })}
          onRetry={reloadSlots}
          emptyText="This doctor has no open times right now. Please check back soon."
        />
      ) : (
        <Text style={styles.muted}>Pick a doctor to see their open times.</Text>
      )}

      {slot ? (
        <Text style={styles.chosen}>
          Chosen: {formatDayLabel(slot.date)} at {formatTimeLabel(slot.time)}
        </Text>
      ) : null}

      <Text style={styles.step}>4. Your details</Text>
      <TextInput
        style={styles.input}
        placeholder="Phone (optional)"
        placeholderTextColor="#94a3b8"
        value={phone}
        onChangeText={setPhone}
        maxLength={20}
        keyboardType="phone-pad"
      />
      <TextInput
        style={[styles.input, styles.area]}
        placeholder="Reason for visit (optional)"
        placeholderTextColor="#94a3b8"
        value={reason}
        onChangeText={setReason}
        maxLength={REASON_MAX_LENGTH}
        multiline
      />

      {needsConsent ? (
        <Pressable
          style={styles.consentRow}
          onPress={() => setConsent((v) => !v)}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: consent }}
        >
          <View style={[styles.checkbox, consent && styles.checkboxOn]}>
            {consent ? <Ionicons name="checkmark" size={16} color="#fff" /> : null}
          </View>
          <Text style={styles.consentText}>{CONSENT_TEXT}</Text>
        </Pressable>
      ) : null}

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <Pressable
        style={[styles.btn, !canBook && styles.btnDisabled]}
        onPress={confirm}
        disabled={submitting || (!!token && consentMissing)}
      >
        {submitting ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.btnText}>
            {token ? "Confirm booking" : "Sign in to book"}
          </Text>
        )}
      </Pressable>
      {needsConsent && !consent ? (
        <Text style={styles.hint}>
          Tick the consent box above to book an online consultation.
        </Text>
      ) : null}
      {doctor && slot ? (
        <Text style={styles.summary}>
          {mode === "video" ? "Online consultation" : "Clinic visit"} with {doctor.name} on{" "}
          {formatDayLabel(slot.date)} at {formatTimeLabel(slot.time)}
        </Text>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, paddingBottom: 44, backgroundColor: colors.bg },
  title: { fontSize: 22, fontWeight: "800", color: colors.navy },
  lead: { marginTop: 6, color: colors.body },
  step: {
    marginTop: 22,
    marginBottom: 10,
    fontSize: 16,
    fontWeight: "800",
    color: colors.navy,
  },
  modeRow: { flexDirection: "row", gap: 10 },
  mode: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderWidth: 1,
    borderColor: "#cbd5e1",
    backgroundColor: "#fff",
    borderRadius: 12,
    paddingVertical: 13,
  },
  modeActive: { backgroundColor: colors.navy, borderColor: colors.navy },
  modeText: { color: colors.navy, fontWeight: "700", fontSize: 14 },
  modeTextActive: { color: "#fff" },
  modeOff: { opacity: 0.45 },
  doctor: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
  },
  doctorActive: { borderColor: colors.teal, backgroundColor: "#f2fffd" },
  doctorBody: { flex: 1 },
  doctorName: { fontWeight: "800", color: colors.navy, fontSize: 15 },
  doctorMeta: { marginTop: 3, color: colors.body, fontSize: 13 },
  doctorFee: { marginTop: 6, color: colors.teal, fontWeight: "700", fontSize: 13 },
  chosen: { marginTop: 12, color: colors.navy, fontWeight: "700" },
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
  area: { minHeight: 84, textAlignVertical: "top" },
  consentRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    borderRadius: 12,
    padding: 14,
    marginTop: 4,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: "#94a3b8",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 1,
  },
  checkboxOn: { backgroundColor: colors.teal, borderColor: colors.teal },
  consentText: { flex: 1, color: colors.navy, lineHeight: 20 },
  btn: {
    marginTop: 18,
    backgroundColor: colors.teal,
    borderRadius: 12,
    paddingVertical: 15,
    alignItems: "center",
  },
  btnDisabled: { opacity: 0.5 },
  btnText: { color: "#fff", fontWeight: "800", fontSize: 15 },
  hint: { marginTop: 8, color: colors.body, textAlign: "center", fontSize: 13 },
  summary: { marginTop: 12, color: colors.body, textAlign: "center", fontSize: 13 },
  state: { alignItems: "flex-start", gap: 10 },
  retry: {
    backgroundColor: colors.teal,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  retryText: { color: "#fff", fontWeight: "700" },
  muted: { color: colors.body },
  error: { color: "#b91c1c", marginTop: 10 },
});
