import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Pressable, StyleSheet, View } from "react-native";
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
import { DisconnectReason, LocalVideoTrack, MediaDeviceFailure, Track } from "livekit-client";
import type { LocalParticipant, RoomOptions } from "livekit-client";
import { colors } from "../lib/theme";
import { Text } from "./ui";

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
  /** Called when the person hangs up. */
  onLeave: () => void;
  /** Called when a connected call ends without Hang up (the connection was lost or closed). */
  onDropped: () => void;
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
  onDropped,
  onFailed,
  onPermissionDenied,
}: Props) {
  const connected = useRef(false);
  const hungUp = useRef(false);
  // Set once the screen has been told how this call ended, so it is told only once.
  const ended = useRef(false);
  // A short plain-words message over the call; the call itself carries on.
  const [notice, setNotice] = useState("");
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

  const deny = useCallback(() => {
    if (ended.current || hungUp.current) return;
    ended.current = true;
    onPermissionDenied();
  }, [onPermissionDenied]);

  const fail = useCallback(() => {
    if (ended.current || hungUp.current) return;
    ended.current = true;
    onFailed("The call could not be connected. Check your internet and try again.");
  }, [onFailed]);

  // A disconnect before the call ever connected is a failed join (livekit-client
  // reports Disconnected before the error). A connected call that closes without
  // Hang up was dropped. Leaving the screen ourselves is neither.
  const handleDisconnected = useCallback(
    (reason?: DisconnectReason) => {
      if (hungUp.current || ended.current) return;
      if (reason === DisconnectReason.CLIENT_INITIATED) return;
      if (connected.current) {
        ended.current = true;
        onDropped();
      } else {
        fail();
      }
    },
    [onDropped, fail]
  );

  // A refused camera or microphone is a permission problem, never "check your
  // internet". After the call connected, any other error (a camera that would
  // not start, a track that would not publish) keeps the call and says so.
  const handleError = useCallback(
    (error: Error) => {
      if (hungUp.current || ended.current) return;
      if (MediaDeviceFailure.getFailure(error) === MediaDeviceFailure.PermissionDenied) {
        deny();
      } else if (connected.current) {
        setNotice("Your camera or microphone could not start. The call is still on.");
      } else {
        fail();
      }
    },
    [deny, fail]
  );

  const handleMediaFailure = useCallback(
    (failure?: MediaDeviceFailure) => {
      if (hungUp.current || ended.current) return;
      if (failure === MediaDeviceFailure.PermissionDenied) deny();
      else if (failure) setNotice("Your camera or microphone could not start. The call is still on.");
    },
    [deny]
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
        notice={notice}
        setNotice={setNotice}
        onHangUp={handleHangUp}
      />
    </LiveKitRoom>
  );
}

function RoomView({
  doctorName,
  registrationNumber,
  notice,
  setNotice,
  onHangUp,
}: Pick<Props, "doctorName" | "registrationNumber"> & {
  notice: string;
  setNotice: (message: string) => void;
  onHangUp: () => void;
}) {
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
          if (prior.mic) {
            localParticipant
              .setMicrophoneEnabled(true)
              .catch(() => setNotice("Could not turn the microphone on"));
          }
          if (prior.cam) {
            turnCameraOn(localParticipant, facing.current).catch(() =>
              setNotice("Could not turn the camera on")
            );
          }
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
  }, [localParticipant, setNotice]);

  async function toggleMic() {
    setBusy(true);
    setNotice("");
    try {
      await localParticipant.setMicrophoneEnabled(!isMicrophoneEnabled);
    } catch {
      setNotice(isMicrophoneEnabled ? "Could not mute the microphone" : "Could not turn the microphone on");
    } finally {
      setBusy(false);
    }
  }

  async function toggleCamera() {
    setBusy(true);
    setNotice("");
    try {
      if (isCameraEnabled) await localParticipant.setCameraEnabled(false);
      else await turnCameraOn(localParticipant, facing.current);
    } catch {
      // The button follows the real state of the camera, so it stays honest.
      setNotice(isCameraEnabled ? "Could not turn the camera off" : "Could not turn the camera on");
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

      {notice ? (
        <View style={[styles.notice, { bottom: insets.bottom + 112 }]} accessibilityLiveRegion="polite">
          <Text style={styles.noticeText}>{notice}</Text>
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

/**
 * Turn the camera on again with the facing mode in use. The old track remembers
 * the device it was first given, and the phone can refuse that device after the
 * camera was stopped (OverconstrainedError), so a fresh track is made instead.
 */
async function turnCameraOn(participant: LocalParticipant, facingMode: "user" | "environment") {
  const old = participant.getTrackPublication(Track.Source.Camera)?.track;
  if (old) await participant.unpublishTrack(old, true);
  await participant.setCameraEnabled(true, { facingMode });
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
  // Square corners: the camera picture is drawn on its own Android surface,
  // which a rounded parent cannot clip, so a rounded frame left its corners
  // showing. With a square frame the picture and the frame line up.
  selfWrap: {
    position: "absolute",
    right: 14,
    width: 104,
    height: 148,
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
  notice: {
    position: "absolute",
    left: 16,
    right: 16,
    backgroundColor: "rgba(185,28,28,0.92)",
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  noticeText: { color: "#fff", fontWeight: "600", textAlign: "center" },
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
