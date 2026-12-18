import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  api,
  Department,
  Doctor,
  Slot,
  errorText,
  formatInr,
  isConflict,
} from "../src/lib/api";
import { useAuth } from "../src/lib/auth";
import { colors } from "../src/lib/theme";
import { SlotPicker } from "../src/components/SlotPicker";
import { DoctorAvatar } from "../src/components/DoctorCard";
import { ConfirmSheet } from "../src/components/ConfirmSheet";
import { Button, Text, TextInput } from "../src/components/ui";
import { DoctorReminder } from "../src/components/DoctorReminder";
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
  const insets = useSafeAreaInsets();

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
  // What the server answered to the booking, shown in the result sheet.
  const [result, setResult] = useState<"confirmed" | "requested" | null>(null);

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
  // Signed out, the button always works: it opens the sign-in screen.
  const blocked = !!token && (!doctorId || !slot || consentMissing);

  // The line above the button says why it is off, or what will be booked.
  const footerHint = !slot
    ? "Pick a time to continue."
    : consentMissing
      ? "Tick the consent box above to book an online consultation."
      : doctor
        ? `${mode === "video" ? "Online consultation" : "Clinic visit"} with ${doctor.name} on ${formatDayLabel(
            slot.date
          )} at ${formatTimeLabel(slot.time)}`
        : "";

  function finish() {
    setResult(null);
    router.replace("/appointments");
  }

  async function confirm() {
    if (!token) {
      // The choices stay on this screen: the sign-in screen is a modal above it.
      router.push("/login?next=back");
      return;
    }
    // The button is off until a time is picked and, online, the consent is ticked.
    if (!doctorId || !slot || consentMissing) return;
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
      setResult(booked.status === "confirmed" ? "confirmed" : "requested");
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
    <View style={styles.screen}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.page}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.title} accessibilityRole="header">
          Book your visit
        </Text>
        {department ? (
          <Text style={styles.lead}>In {department.shortName || department.name}</Text>
        ) : (
          <Text style={styles.lead}>Choose a doctor, a day and a free time.</Text>
        )}

        <Text style={styles.step} accessibilityRole="header">
          1. Visit type
        </Text>
        <View style={styles.modeRow}>
          <Pressable
            onPress={() => setMode("clinic")}
            style={[styles.mode, mode === "clinic" && styles.selected]}
            accessibilityRole="button"
            accessibilityState={{ selected: mode === "clinic" }}
          >
            <Ionicons
              name="business-outline"
              size={18}
              color={mode === "clinic" ? "#FFFFFF" : colors.navy}
            />
            <Text style={[styles.modeText, mode === "clinic" && styles.selectedText]}>
              Clinic visit
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setMode("video")}
            disabled={videoOff}
            style={[styles.mode, mode === "video" && styles.selected, videoOff && styles.modeOff]}
            accessibilityRole="button"
            accessibilityState={{ selected: mode === "video", disabled: videoOff }}
          >
            <Ionicons
              name="videocam-outline"
              size={18}
              color={mode === "video" ? "#FFFFFF" : colors.navy}
            />
            <Text style={[styles.modeText, mode === "video" && styles.selectedText]}>
              Online consultation
            </Text>
          </Pressable>
        </View>
        {videoOff ? (
          <Text style={styles.hint}>
            Online consultations are not set up yet. Please book a clinic visit for now.
          </Text>
        ) : null}

        <Text style={styles.step} accessibilityRole="header">
          2. Doctor
        </Text>
        {doctorsLoading ? (
          <ActivityIndicator color={colors.tealDark} />
        ) : doctorsError ? (
          <View style={styles.state}>
            <Text style={styles.error}>{doctorsError}</Text>
            <Button label="Try again" onPress={() => setDoctorsTry((n) => n + 1)} />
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
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
              >
                <DoctorAvatar doctor={d} size={48} />
                <View style={styles.doctorBody}>
                  <Text style={styles.doctorName}>{d.name}</Text>
                  <Text style={styles.doctorMeta}>{d.specialty}</Text>
                  <Text style={styles.doctorFee}>{formatInr(d.fee)} / visit</Text>
                </View>
                {active ? (
                  <Ionicons name="checkmark-circle" size={24} color={colors.navy} />
                ) : null}
              </Pressable>
            );
          })
        )}

        <Text style={styles.step} accessibilityRole="header">
          3. Date and time
        </Text>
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

        <Text style={styles.step} accessibilityRole="header">
          4. Your details
        </Text>
        <TextInput
          placeholder="Phone (optional)"
          value={phone}
          onChangeText={setPhone}
          maxLength={20}
          keyboardType="phone-pad"
        />
        <TextInput
          style={styles.area}
          placeholder="Reason for visit (optional)"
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
              {consent ? <Ionicons name="checkmark" size={16} color="#FFFFFF" /> : null}
            </View>
            <Text style={styles.consentText}>{CONSENT_TEXT}</Text>
          </Pressable>
        ) : null}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: 12 + insets.bottom }]}>
        {error ? (
          <Text style={styles.footerError} accessibilityLiveRegion="polite">
            {error}
          </Text>
        ) : footerHint ? (
          <Text style={styles.footerHint} accessibilityLiveRegion="polite">
            {footerHint}
          </Text>
        ) : null}
        <DoctorReminder />
        <Button
          label={token ? "Confirm booking" : "Sign in to book"}
          onPress={confirm}
          disabled={blocked}
          loading={submitting}
        />
      </View>

      <ConfirmSheet
        visible={result !== null}
        icon="checkmark-circle-outline"
        tone="success"
        title={result === "confirmed" ? "Booked" : "Request sent"}
        message={
          result === "confirmed"
            ? "Your appointment is confirmed."
            : "The clinic will confirm your visit."
        }
        actions={[{ label: "OK", onPress: finish }]}
        onClose={finish}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  scroll: { flex: 1 },
  page: { padding: 20, paddingBottom: 24 },
  title: { fontSize: 24, fontWeight: "800", color: colors.navy },
  lead: { marginTop: 6, color: colors.body, fontSize: 16 },
  step: {
    marginTop: 22,
    marginBottom: 10,
    fontSize: 17,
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
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    borderRadius: 12,
    paddingHorizontal: 8,
    minHeight: 48,
  },
  modeText: { color: colors.navy, fontWeight: "700", fontSize: 15 },
  modeOff: { opacity: 0.45 },
  // The one selected look of every chip in the app: navy with white text.
  selected: { backgroundColor: colors.navy, borderColor: colors.navy },
  selectedText: { color: "#FFFFFF" },
  doctor: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: colors.surface,
    borderWidth: 2,
    borderColor: colors.border,
    borderRadius: 14,
    padding: 13,
    marginBottom: 10,
  },
  doctorActive: { borderColor: colors.navy },
  doctorBody: { flex: 1 },
  doctorName: { fontWeight: "800", color: colors.navy, fontSize: 16 },
  doctorMeta: { marginTop: 2, color: colors.body, fontSize: 14 },
  doctorFee: { marginTop: 4, color: colors.tealDark, fontWeight: "700", fontSize: 14 },
  chosen: { marginTop: 14, color: colors.navy, fontWeight: "700", fontSize: 15 },
  area: { minHeight: 88, textAlignVertical: "top" },
  consentRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: 14,
    marginTop: 4,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: colors.slate,
    alignItems: "center",
    justifyContent: "center",
  },
  checkboxOn: { backgroundColor: colors.navy, borderColor: colors.navy },
  consentText: { flex: 1, color: colors.navy, lineHeight: 21, fontSize: 15 },
  hint: { marginTop: 8, color: colors.body, fontSize: 14 },
  footer: {
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingHorizontal: 20,
    paddingTop: 10,
    gap: 8,
  },
  footerHint: { color: colors.body, textAlign: "center", fontSize: 14, lineHeight: 19 },
  footerError: { color: colors.danger, textAlign: "center", fontSize: 14, lineHeight: 19 },
  state: { alignItems: "flex-start", gap: 10 },
  muted: { color: colors.body },
  error: { color: colors.danger, marginTop: 10 },
});
