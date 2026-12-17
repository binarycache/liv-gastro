/**
 * Slot dates and times are clinic time in Lucknow: Asia/Kolkata, UTC+05:30,
 * with no daylight saving. The server may run in any zone, so the conversion
 * is done from the wall clock rather than from the server's local time.
 */
const CLINIC_OFFSET_MINUTES = 5 * 60 + 30;

/**
 * The instant a slot starts, from its "YYYY-MM-DD" date and "HH:mm" time read
 * as clinic time in Lucknow.
 */
export function slotStart(date: string, time: string): Date {
  const [year, month, day] = date.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  const utc = Date.UTC(
    year,
    (month ?? 1) - 1,
    day ?? 1,
    hour ?? 0,
    minute ?? 0,
    0,
    0
  );
  return new Date(utc - CLINIC_OFFSET_MINUTES * 60 * 1000);
}

/** True when the slot starts before `now` (default: the current time). */
export function isPast(
  date: string,
  time: string,
  now: Date = new Date()
): boolean {
  const start = slotStart(date, time).getTime();
  // A date or time that cannot be read is treated as past, never as bookable.
  if (Number.isNaN(start)) return true;
  return start < now.getTime();
}

/** The minutes between now and the slot start; negative once it has started. */
export function minutesUntil(
  date: string,
  time: string,
  now: Date = new Date()
): number {
  const start = slotStart(date, time).getTime();
  if (Number.isNaN(start)) return Number.NEGATIVE_INFINITY;
  return (start - now.getTime()) / 60000;
}

/** A slot date is "YYYY-MM-DD" and a real calendar day. */
export function isValidSlotDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const [year, month, day] = value.split("-").map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

/** A slot time is "HH:mm" on a 24 hour clock, 00:00 to 23:59. */
export function isValidSlotTime(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{2}:\d{2}$/.test(value)) return false;
  const [hour, minute] = value.split(":").map(Number);
  return hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59;
}
