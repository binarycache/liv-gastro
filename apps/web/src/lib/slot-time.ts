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
  return slotStart(date, time).getTime() < now.getTime();
}
