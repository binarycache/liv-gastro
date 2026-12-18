import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  AudioSession,
  LiveKitRoom,
  VideoTrack,
  isTrackReference,
  registerGlobals,
  useLocalParticipant,
  useRoomContext,
  useTracks,
} from "@livekit/react-native";
import { LocalVideoTrack, MediaDeviceFailure, Track } from "livekit-client";
import type { RoomOptions } from "livekit-client";
import { colors } from "../lib/api";

// Sets up WebRTC for JavaScript. The consult screen loads this file only when
// a call is about to start, so the rest of the app never pays for it.
registerGlobals();

// One object for the life of the app: a new one on every render would make the room reconnect.
const ROOM_OPTIONS: RoomOptions = { adaptiveStream: { pixelDensity: "screen" } };

type Props = {
  serverUrl: string;
  token: string;
  /** The doctor's name and medical council number, shown for the whole call. */
  doctorName: string;
  registrationNumber?: string | null;
  /** Called when the call ends: hang up, or the connection is closed. */
  onLeave: () => void;
  /** Called when the room cannot be joined; the message is in plain words. */
  onFailed: (message: string) => void;
  /** Called when the phone refuses the camera or the microphone. */
  onPermissionDenied: () => void;
};

export function ConsultRoom({
  serverUrl,
  token,
  doctorName,
  registrationNumber,
  onLeave,
  onFailed,
  onPermissionDenied,
}: Props) {
  const connected = useRef(false);
  const hungUp = useRef(false);
  // The phone's audio session (speaker, bluetooth, call volume) lives as long as the call.
  useEffect(() => {
    AudioSession.startAudioSession();
    return () => {
      AudioSession.stopAudioSession();
    };
  }, []);

  // These handlers keep their identity between renders: a new function passed to
  // LiveKitRoom would make it connect again.
  const handleConnected = useCallback(() => {
    connected.current = true;
  }, []);

  // A disconnect before the call ever connected is a failed join, not a hang-up
  // (livekit-client reports Disconnected before the error). Once connected, or
  // after the person hangs up, it ends the call.
  const handleDisconnected = useCallback(() => {
    if (hungUp.current || connected.current) onLeave();
    else onFailed("The call could not be connected. Check your internet and try again.");
  }, [onLeave, onFailed]);

  const handleError = useCallback(() => {
    if (hungUp.current) return;
    onFailed("The call could not be connected. Check your internet and try again.");
  }, [onFailed]);

  const handleMediaFailure = useCallback(
    (failure?: MediaDeviceFailure) => {
      if (failure === MediaDeviceFailure.PermissionDenied) onPermissionDenied();
    },
    [onPermissionDenied]
  );

  // Leaving is safe to call twice: the screen ignores the second call.
  const handleHangUp = useCallback(() => {
    hungUp.current = true;
    onLeave();
  }, [onLeave]);

  return (
    <LiveKitRoom
      serverUrl={serverUrl}
      token={token}
      connect
      audio
      video
      options={ROOM_OPTIONS}
      onConnected={handleConnected}
      onDisconnected={handleDisconnected}
      onError={handleError}
      onMediaDeviceFailure={handleMediaFailure}
    >
      <RoomView
        doctorName={doctorName}
        registrationNumber={registrationNumber}
        onHangUp={handleHangUp}
      />
    </LiveKitRoom>
  );
}

function RoomView({
  doctorName,
  registrationNumber,
  onHangUp,
}: Pick<Props, "doctorName" | "registrationNumber"> & { onHangUp: () => void }) {
  const insets = useSafeAreaInsets();
  const room = useRoomContext();
  const { localParticipant, isMicrophoneEnabled, isCameraEnabled } = useLocalParticipant();
  const tracks = useTracks([Track.Source.Camera]);
  const facing = useRef<"user" | "environment">("user");
  const [busy, setBusy] = useState(false);

  const remote = tracks.find((t) => !t.participant.isLocal);
  const local = tracks.find((t) => t.participant.isLocal);
  const remoteVideo = remote && isTrackReference(remote) ? remote : undefined;
  const localVideo = local && isTrackReference(local) ? local : undefined;
  const otherHere = Boolean(remote);

  // In the background the camera and microphone go off, and come back as they were.
  const before = useRef<{ mic: boolean; cam: boolean } | null>(null);
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        const prior = before.current;
        before.current = null;
        if (prior) {
          if (prior.mic) localParticipant.setMicrophoneEnabled(true).catch(() => {});
          if (prior.cam) localParticipant.setCameraEnabled(true).catch(() => {});
        }
      } else if (before.current === null) {
        before.current = {
          mic: localParticipant.isMicrophoneEnabled,
          cam: localParticipant.isCameraEnabled,
        };
        localParticipant.setMicrophoneEnabled(false).catch(() => {});
        localParticipant.setCameraEnabled(false).catch(() => {});
      }
    });
    return () => sub.remove();
  }, [localParticipant]);

  async function toggleMic() {
    setBusy(true);
    try {
      await localParticipant.setMicrophoneEnabled(!isMicrophoneEnabled);
    } finally {
      setBusy(false);
    }
  }

  async function toggleCamera() {
    setBusy(true);
    try {
      await localParticipant.setCameraEnabled(!isCameraEnabled);
    } finally {
      setBusy(false);
    }
  }

  async function switchCamera() {
    const pub = localParticipant.getTrackPublication(Track.Source.Camera);
    const track = pub?.track;
    if (!(track instanceof LocalVideoTrack)) return;
    const next = facing.current === "user" ? "environment" : "user";
    setBusy(true);
    try {
      await track.restartTrack({ facingMode: next });
      facing.current = next;
    } catch {
      // The phone has one camera, or it is busy: keep the one we have.
    } finally {
      setBusy(false);
    }
  }

  function hangUp() {
    onHangUp();
    room.disconnect();
  }

  return (
    <View style={styles.root}>
      {remoteVideo ? (
        <VideoTrack trackRef={remoteVideo} style={styles.remote} objectFit="cover" />
      ) : (
        <View style={[styles.remote, styles.waiting]}>
          <Ionicons
            name={otherHere ? "videocam-off-outline" : "time-outline"}
            size={44}
            color="#fff"
          />
          <Text style={styles.waitingTitle}>
            {otherHere ? "Their camera is off" : "Waiting for them to join"}
          </Text>
          <Text style={styles.waitingText}>
            {otherHere
              ? "You can still hear each other."
              : "You are in the room. The call starts when the other person joins."}
          </Text>
        </View>
      )}

      <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
        <Text style={styles.doctor}>{doctorName}</Text>
        {registrationNumber ? (
          <Text style={styles.reg}>Registration no. {registrationNumber}</Text>
        ) : null}
      </View>

      {localVideo && isCameraEnabled ? (
        <View style={[styles.selfWrap, { top: insets.top + 70 }]}>
          <VideoTrack
            trackRef={localVideo}
            style={styles.self}
            objectFit="cover"
            mirror={facing.current === "user"}
            zOrder={1}
          />
        </View>
      ) : null}

      <View style={[styles.controls, { paddingBottom: insets.bottom + 16 }]}>
        <RoundButton
          icon={isMicrophoneEnabled ? "mic-outline" : "mic-off-outline"}
          label={isMicrophoneEnabled ? "Mute" : "Unmute"}
          active={!isMicrophoneEnabled}
          disabled={busy}
          onPress={toggleMic}
        />
        <RoundButton
          icon={isCameraEnabled ? "videocam-outline" : "videocam-off-outline"}
          label={isCameraEnabled ? "Camera off" : "Camera on"}
          active={!isCameraEnabled}
          disabled={busy}
          onPress={toggleCamera}
        />
        <RoundButton
          icon="camera-reverse-outline"
          label="Switch"
          disabled={busy || !isCameraEnabled}
          onPress={switchCamera}
        />
        <RoundButton icon="call" label="Hang up" danger onPress={hangUp} />
      </View>
    </View>
  );
}

function RoundButton({
  icon,
  label,
  onPress,
  active,
  danger,
  disabled,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  active?: boolean;
  danger?: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={[styles.btnWrap, disabled && styles.btnDisabled]}
    >
      <View style={[styles.btn, active && styles.btnActive, danger && styles.btnDanger]}>
        <Ionicons name={icon} size={24} color={active ? colors.navy : "#fff"} />
      </View>
      <Text style={styles.btnLabel}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#0b1b2e" },
  remote: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 },
  waiting: { alignItems: "center", justifyContent: "center", padding: 32, gap: 10 },
  waitingTitle: { color: "#fff", fontSize: 18, fontWeight: "800", textAlign: "center" },
  waitingText: { color: "rgba(255,255,255,0.8)", textAlign: "center", lineHeight: 20 },
  header: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 16,
    paddingBottom: 12,
    backgroundColor: "rgba(0,28,60,0.55)",
  },
  doctor: { color: "#fff", fontSize: 17, fontWeight: "800" },
  reg: { color: "rgba(255,255,255,0.85)", fontSize: 12, marginTop: 2 },
  selfWrap: {
    position: "absolute",
    right: 14,
    width: 104,
    height: 148,
    borderRadius: 12,
    overflow: "hidden",
    borderWidth: 2,
    borderColor: "rgba(255,255,255,0.8)",
    backgroundColor: "#000",
  },
  self: { flex: 1 },
  controls: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: "row",
    justifyContent: "space-around",
    paddingTop: 14,
    paddingHorizontal: 8,
    backgroundColor: "rgba(0,28,60,0.55)",
  },
  btnWrap: { alignItems: "center", width: 74 },
  btn: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.22)",
  },
  btnActive: { backgroundColor: "#fff" },
  btnDanger: { backgroundColor: "#dc2626" },
  btnDisabled: { opacity: 0.5 },
  btnLabel: { color: "#fff", fontSize: 11, marginTop: 5, fontWeight: "600" },
});
