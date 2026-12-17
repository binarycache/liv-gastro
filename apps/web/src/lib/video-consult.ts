import { slotStart } from "./slot-time";

/**
 * A video consult is a private room for the visit's patient and its doctor.
 * Join opens a little before the slot starts and the room closes an hour
 * after it, so a pass never outlives the visit.
 */

/** Join opens this many minutes before the slot start. */
export const VIDEO_OPENS_MINUTES_BEFORE = 15;

/** The room closes this many minutes after the slot start. */
export const VIDEO_WINDOW_MINUTES = 60;

/** A pass never lasts longer than this, whatever the window says. */
export const VIDEO_MAX_TOKEN_SECONDS = 2 * 60 * 60;

export type VideoWindow = { opensAt: Date; endsAt: Date };

/** The window of a video visit, from its slot's date and time. */
export function videoWindow(date: string, time: string): VideoWindow {
  const start = slotStart(date, time).getTime();
  return {
    opensAt: new Date(start - VIDEO_OPENS_MINUTES_BEFORE * 60 * 1000),
    endsAt: new Date(start + VIDEO_WINDOW_MINUTES * 60 * 1000),
  };
}

/** When Join becomes active for a video visit. */
export function videoOpensAt(date: string, time: string): Date {
  return videoWindow(date, time).opensAt;
}

/** An appointment as the app lists it, with the slot's date and time. */
type WithSlot = {
  mode?: string | null;
  slot?: { date: string; time: string } | null;
};

/**
 * The appointment plus `videoOpensAt` (an ISO string in UTC) for a video
 * visit, so the app knows when Join becomes active. A clinic visit, or one
 * whose slot is gone, gets null.
 */
export function withVideoOpensAt<T extends WithSlot>(
  appointment: T
): T & { videoOpensAt: string | null } {
  const slot = appointment.slot;
  const opens =
    appointment.mode === "video" && slot
      ? videoOpensAt(slot.date, slot.time).toISOString()
      : null;
  return { ...appointment, videoOpensAt: opens };
}

/** One room per appointment, so two visits never share a room. */
export function videoRoomName(appointmentId: string): string {
  return "consult-" + appointmentId;
}

export type VideoSettings = { url: string; apiKey: string; apiSecret: string };

/**
 * The LiveKit settings, or null when any of them is missing or blank. The
 * secret is only ever handed to the SDK, never logged and never returned.
 */
export function readVideoSettings(): VideoSettings | null {
  const url = (process.env.LIVEKIT_URL ?? "").trim();
  const apiKey = (process.env.LIVEKIT_API_KEY ?? "").trim();
  const apiSecret = (process.env.LIVEKIT_API_SECRET ?? "").trim();
  if (!url || !apiKey || !apiSecret) return null;
  return { url, apiKey, apiSecret };
}
