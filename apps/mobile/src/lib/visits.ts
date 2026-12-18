import type { Appointment } from "./api";
import { isSlotPast, slotStartMs, videoEndsMs } from "./slot-format";

/** The statuses a visit can still be changed from. */
export const LIVE = ["pending", "confirmed"];

/** "Pending", "Confirmed", "Cancelled", "Completed", "No show". */
export function statusLabel(status: string): string {
  if (status === "no-show") return "No show";
  if (!status) return "Pending";
  return status.charAt(0).toUpperCase() + status.slice(1);
}

/**
 * A live visit that still belongs under Upcoming. An online consultation stays
 * there until its room closes, because the patient can join after it starts.
 */
export function isCurrent(a: Appointment, now: number): boolean {
  if (!LIVE.includes(a.status)) return false;
  if (!a.slot) return true;
  if (a.mode === "video") return now <= videoEndsMs(a.slot.date, a.slot.time);
  return !isSlotPast(a.slot.date, a.slot.time, now);
}

/** Where the Join consultation button stands for a visit right now. */
export function joinState(a: Appointment, now: number): "early" | "open" | "ended" {
  if (!a.slot) return "early";
  if (now > videoEndsMs(a.slot.date, a.slot.time)) return "ended";
  const opensAt = a.videoOpensAt ? Date.parse(a.videoOpensAt) : slotStartMs(a.slot.date, a.slot.time);
  if (Number.isNaN(opensAt) || now < opensAt) return "early";
  return "open";
}
