import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  Linking,
  PermissionsAndroid,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { ApiError, ConsultPass, api, colors, errorText } from "../../src/lib/api";
import { useAuth } from "../../src/lib/auth";
import { formatClinicTime } from "../../src/lib/slot-format";

type Stage =
  | { kind: "prejoin" }
  | { kind: "loading" }
  | { kind: "dropped" }
  | { kind: "problem"; title: string; message: string; retry: boolean }
  | { kind: "denied" }
  | { kind: "room"; pass: ConsultPass };

type Who = { name: string; registrationNumber: string | null };

/** The API's refusal, in the words a patient should read. */
function problemFor(
  e: unknown,
  doctor: boolean
): { title: string; message: string; retry: boolean } {
  if (e instanceof ApiError) {
    switch (e.code) {
      case "TOO_EARLY": {
        const at = typeof e.data?.opensAt === "string" ? formatClinicTime(e.data.opensAt) : "";
        return {
          title: "Not open yet",
          message: at
            ? `Your consultation opens at ${at}. Come back then and tap Join consultation.`
            : "Your consultation has not opened yet. Come back a little before the visit.",
          retry: true,
        };
      }
      case "ENDED":
        return {
          title: "Consultation ended",
          message: doctor
            ? "This consultation has ended."
            : "This consultation has ended. If you still need the doctor, book a new visit.",
          retry: false,
        };
      case "NOT_ACTIVE":
        return {
          title: "Visit not active",
          message: "This visit was cancelled or finished, so it cannot be joined.",
          retry: false,
        };
      case "NOT_VIDEO":
        return {
          title: "Not an online consultation",
          message: doctor
            ? "This is a clinic visit, not an online consultation."
            : "This is a clinic visit. Please come to the clinic at the booked time.",
          retry: false,
        };
      case "VIDEO_NOT_CONFIGURED":
        return {
          title: "Not set up yet",
          message: "Online consultations are not set up yet. The clinic will call you.",
          retry: false,
        };
    }
    if (e.status === 401) {
      return {
        title: "Please sign in again",
        message: "Your sign-in has expired. Sign in and try again.",
        retry: false,
      };
    }
    if (e.status === 403) {
      return {
        title: "You cannot join this visit",
        message: "This online consultation belongs to someone else.",
        retry: false,
      };
    }
    if (e.status === 404) {
      return {
        title: "Visit not found",
        message: "We could not find this visit. It may have been removed.",
        retry: false,
      };
    }
  }
  return {
    title: "Could not start the consultation",
    message: errorText(e, "Something went wrong. Please try again."),
    retry: true,
  };
}

/** Camera and microphone: asked on Android here. On iOS the call asks when it starts. */
async function hasMediaPermission(): Promise<boolean> {
  if (Platform.OS !== "android") return true;
  const [cam, mic] = await Promise.all([
    PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.CAMERA),
    PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO),
  ]);
  return cam && mic;
}

async function askMediaPermission(): Promise<boolean> {
  if (Platform.OS !== "android") return true;
  const result = await PermissionsAndroid.requestMultiple([
    PermissionsAndroid.PERMISSIONS.CAMERA,
    PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
  ]);
  return (
    result[PermissionsAndroid.PERMISSIONS.CAMERA] === PermissionsAndroid.RESULTS.GRANTED &&
    result[PermissionsAndroid.PERMISSIONS.RECORD_AUDIO] === PermissionsAndroid.RESULTS.GRANTED
  );
}

export default function ConsultScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { token, user } = useAuth();
  // A doctor joins the same room as the patient, from the Today tab.
  const isDoctor = user?.role === "DOCTOR";
  const homePath = isDoctor ? "/today" : "/appointments";
  // Nothing starts from a link alone: the call, the camera and the microphone
  // wait for the person to tap Join consultation.
  const [stage, setStage] = useState<Stage>({ kind: "prejoin" });
  const [who, setWho] = useState<Who>({
    name: isDoctor ? "Your patient" : "Your doctor",
    registrationNumber: null,
  });
  const passRef = useRef<ConsultPass | null>(null);
  const leftRef = useRef(false);

  const leave = useCallback(() => {
    if (leftRef.current) return;
    leftRef.current = true;
    if (router.canGoBack()) router.back();
    else router.replace(homePath);
  }, [homePath]);

  const failed = useCallback(
    (message: string) =>
      setStage({ kind: "problem", title: "Could not join", message, retry: true }),
    []
  );
  const denied = useCallback(() => setStage({ kind: "denied" }), []);
  // A connected call that closed without Hang up. Only a call still on screen can be dropped.
  const dropped = useCallback(
    () => setStage((prev) => (prev.kind === "room" ? { kind: "dropped" } : prev)),
    []
  );

  // Who the call is with, for the pre-join screen and the call itself: the doctor
  // (with the registration number) or the patient. The call works without it.
  useEffect(() => {
    if (!token || !id) return;
    let live = true;
    Promise.all([api.appointments(token), api.doctors()])
      .then(([visits, doctors]) => {
        if (!live) return;
        const visit = visits.find((v) => v.id === String(id));
        if (visit && isDoctor) {
          if (visit.patientName) setWho({ name: visit.patientName, registrationNumber: null });
        } else {
          const doctor = visit ? doctors.find((d) => d.id === visit.doctorId) : undefined;
          if (doctor) {
            setWho({ name: doctor.name, registrationNumber: doctor.registrationNumber ?? null });
          }
        }
      })
      .catch(() => {
        // keep the plain defaults
      });
    return () => {
      live = false;
    };
  }, [token, id, isDoctor]);

  // Join: get the pass, then the camera and microphone, then the call.
  const start = useCallback(async () => {
    if (!token || !id) return;
    setStage({ kind: "loading" });
    let pass: ConsultPass;
    try {
      pass = await api.consultToken(token, String(id));
    } catch (e) {
      setStage({ kind: "problem", ...problemFor(e, isDoctor) });
      return;
    }
    passRef.current = pass;

    if (await askMediaPermission()) {
      setStage({ kind: "room", pass });
    } else {
      setStage({ kind: "denied" });
    }
  }, [token, id, isDoctor]);

  // Back from the phone's settings with the permissions switched on: carry on to the call.
  useEffect(() => {
    if (stage.kind !== "denied") return;
    const sub = AppState.addEventListener("change", async (state) => {
      if (state === "active" && passRef.current && (await hasMediaPermission())) {
        setStage({ kind: "room", pass: passRef.current });
      }
    });
    return () => sub.remove();
  }, [stage.kind]);

  if (!token) {
    return (
      <Centered>
        <Text style={styles.title}>Sign in to join</Text>
        <Text style={styles.message}>Sign in with the account you booked with.</Text>
        <Pressable style={styles.btn} onPress={() => router.push("/login")}>
          <Text style={styles.btnText}>Sign in</Text>
        </Pressable>
      </Centered>
    );
  }

  if (stage.kind === "room") {
    // Loaded only now: the call code and its native parts are not needed until a call starts.
    let Room: typeof import("../../src/components/ConsultRoom").ConsultRoom | null = null;
    try {
      Room = require("../../src/components/ConsultRoom").ConsultRoom;
    } catch {
      Room = null;
    }
    if (!Room) {
      return (
        <Problem
          title="Could not start the consultation"
          message={
            isDoctor
              ? "Video calls are not available on this phone."
              : "Video calls are not available on this phone. The clinic will call you."
          }
          backLabel={isDoctor ? "Back to today" : "Back to appointments"}
          onBack={leave}
        />
      );
    }
    return (
      <>
        <Stack.Screen options={{ headerShown: false }} />
        <Room
          serverUrl={stage.pass.url}
          token={stage.pass.token}
          doctorName={who.name}
          registrationNumber={who.registrationNumber}
          onLeave={leave}
          onDropped={dropped}
          onFailed={failed}
          onPermissionDenied={denied}
        />
      </>
    );
  }

  if (stage.kind === "prejoin") {
    return (
      <Centered>
        <Stack.Screen options={{ title: "Online consultation" }} />
        <Ionicons name="videocam-outline" size={44} color={colors.navy} />
        <Text style={styles.kicker}>Online consultation</Text>
        <Text style={styles.title}>{who.name}</Text>
        {who.registrationNumber ? (
          <Text style={styles.message}>Registration no. {who.registrationNumber}</Text>
        ) : null}
        <Text style={styles.message}>
          Your camera and microphone start when you join. Tap the button when you are ready.
        </Text>
        <Pressable style={styles.btn} onPress={start} accessibilityRole="button">
          <Text style={styles.btnText}>Join consultation</Text>
        </Pressable>
        <Pressable style={styles.linkBtn} onPress={leave}>
          <Text style={styles.linkText}>{isDoctor ? "Back to today" : "Back to appointments"}</Text>
        </Pressable>
      </Centered>
    );
  }

  if (stage.kind === "dropped") {
    // Rejoining asks for a fresh pass; the server refuses it once the window has closed.
    const open = passRef.current ? Date.parse(passRef.current.expiresAt) > Date.now() : false;
    return (
      <Centered>
        <Ionicons name="cloud-offline-outline" size={44} color={colors.navy} />
        <Text style={styles.title}>The call was disconnected</Text>
        <Text style={styles.message}>
          {open
            ? "The connection was lost. You can rejoin the consultation."
            : "The consultation window has closed."}
        </Text>
        {open ? (
          <Pressable style={styles.btn} onPress={start} accessibilityRole="button">
            <Text style={styles.btnText}>Rejoin</Text>
          </Pressable>
        ) : null}
        <Pressable style={open ? styles.linkBtn : styles.btn} onPress={leave}>
          <Text style={open ? styles.linkText : styles.btnText}>Back</Text>
        </Pressable>
      </Centered>
    );
  }

  if (stage.kind === "denied") {
    return (
      <Centered>
        <Ionicons name="videocam-off-outline" size={44} color={colors.navy} />
        <Text style={styles.title}>Camera and microphone needed</Text>
        <Text style={styles.message}>
          LivGastro needs your camera and microphone so you and your {isDoctor ? "patient" : "doctor"} can see and hear each
          other. Allow them in your phone's settings, then come back here.
        </Text>
        <Pressable style={styles.btn} onPress={() => Linking.openSettings()}>
          <Text style={styles.btnText}>Open settings</Text>
        </Pressable>
        <Pressable style={styles.linkBtn} onPress={start}>
          <Text style={styles.linkText}>Try again</Text>
        </Pressable>
        <Pressable style={styles.linkBtn} onPress={leave}>
          <Text style={styles.linkText}>{isDoctor ? "Back to today" : "Back to appointments"}</Text>
        </Pressable>
      </Centered>
    );
  }

  if (stage.kind === "problem") {
    return (
      <Problem
        title={stage.title}
        message={stage.message}
        backLabel={isDoctor ? "Back to today" : "Back to appointments"}
        onBack={leave}
        onRetry={stage.retry ? start : undefined}
      />
    );
  }

  return (
    <Centered>
      <ActivityIndicator color={colors.teal} size="large" />
      <Text style={styles.message}>Getting your consultation ready...</Text>
    </Centered>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return <View style={styles.center}>{children}</View>;
}

function Problem({
  title,
  message,
  backLabel,
  onBack,
  onRetry,
}: {
  title: string;
  message: string;
  backLabel: string;
  onBack: () => void;
  onRetry?: () => void;
}) {
  return (
    <Centered>
      <Ionicons name="alert-circle-outline" size={44} color={colors.navy} />
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.message}>{message}</Text>
      {onRetry ? (
        <Pressable style={styles.btn} onPress={onRetry}>
          <Text style={styles.btnText}>Try again</Text>
        </Pressable>
      ) : null}
      <Pressable style={onRetry ? styles.linkBtn : styles.btn} onPress={onBack}>
        <Text style={onRetry ? styles.linkText : styles.btnText}>{backLabel}</Text>
      </Pressable>
    </Centered>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 28,
    gap: 12,
  },
  kicker: { color: colors.teal, fontWeight: "800", textTransform: "uppercase", fontSize: 12, letterSpacing: 1 },
  title: { fontSize: 20, fontWeight: "800", color: colors.navy, textAlign: "center" },
  message: { color: colors.body, textAlign: "center", lineHeight: 21 },
  btn: {
    marginTop: 6,
    backgroundColor: colors.teal,
    borderRadius: 12,
    paddingHorizontal: 22,
    paddingVertical: 12,
    alignItems: "center",
  },
  btnText: { color: "#fff", fontWeight: "700" },
  linkBtn: { paddingVertical: 8 },
  linkText: { color: colors.blue, fontWeight: "700" },
});
