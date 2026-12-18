/**
 * Slot dates and times are clinic time in Lucknow: Asia/Kolkata, UTC+05:30,
 * with no daylight saving. The API sends them as wall clock strings
 * ("YYYY-MM-DD" and "HH:mm"), so every label here is built from those strings
 * and never from the phone's own time zone.
 */
const CLINIC_OFFSET_MINUTES = 5 * 60 + 30;

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const FULL_MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

type DateParts = { year: number; month: number; day: number };
type TimeParts = { hour: number; minute: number };

export function parseSlotDate(date: string): DateParts | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) return null;
  return { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) };
}

export function parseSlotTime(time: string): TimeParts | null {
  const match = /^(\d{2}):(\d{2})$/.exec(time);
  if (!match) return null;
  return { hour: Number(match[1]), minute: Number(match[2]) };
}

/** "Fri 19 Dec", the label of a day chip. */
export function formatDayLabel(date: string): string {
  const parts = parseSlotDate(date);
  if (!parts) return date;
  const weekday = WEEKDAYS[new Date(Date.UTC(parts.year, parts.month - 1, parts.day)).getUTCDay()];
  return `${weekday} ${parts.day} ${MONTHS[parts.month - 1]}`;
}

/** "Fri, 19 Dec 2026". */
export function formatLongDate(date: string): string {
  const parts = parseSlotDate(date);
  if (!parts) return date;
  const weekday = WEEKDAYS[new Date(Date.UTC(parts.year, parts.month - 1, parts.day)).getUTCDay()];
  return `${weekday}, ${parts.day} ${MONTHS[parts.month - 1]} ${parts.year}`;
}

/** "6:00 pm" from "18:00". */
export function formatTimeLabel(time: string): string {
  const parts = parseSlotTime(time);
  if (!parts) return time;
  return clockLabel(parts.hour, parts.minute);
}

function clockLabel(hour: number, minute: number): string {
  const suffix = hour < 12 ? "am" : "pm";
  const hour12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${hour12}:${String(minute).padStart(2, "0")} ${suffix}`;
}

/** The instant a slot starts, in milliseconds since the epoch. */
export function slotStartMs(date: string, time: string): number {
  const day = parseSlotDate(date);
  const clock = parseSlotTime(time);
  if (!day || !clock) return Number.NaN;
  return (
    Date.UTC(day.year, day.month - 1, day.day, clock.hour, clock.minute) -
    CLINIC_OFFSET_MINUTES * 60 * 1000
  );
}

/** A video visit's room stays open this long after the slot starts (the server's rule). */
export const VIDEO_WINDOW_MINUTES = 60;

/** The instant an online consultation's room closes, in milliseconds since the epoch. */
export function videoEndsMs(date: string, time: string): number {
  return slotStartMs(date, time) + VIDEO_WINDOW_MINUTES * 60 * 1000;
}

/** True when the slot starts before now. An unreadable slot counts as past. */
export function isSlotPast(date: string, time: string, now: number = Date.now()): boolean {
  const start = slotStartMs(date, time);
  if (Number.isNaN(start)) return true;
  return start < now;
}

/** The clinic's calendar date ("YYYY-MM-DD") at an instant, whatever the phone's own time zone. */
export function clinicDate(ms: number = Date.now()): string {
  const shifted = new Date(ms + CLINIC_OFFSET_MINUTES * 60 * 1000);
  return shifted.toISOString().slice(0, 10);
}

/** A date `days` days after (or before, when negative) another one, both "YYYY-MM-DD". */
export function addDays(date: string, days: number): string {
  const parts = parseSlotDate(date);
  if (!parts) return date;
  const moved = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + days));
  return moved.toISOString().slice(0, 10);
}

/** A doctor may close a visit (done or no-show) from this many minutes before it starts (the server's rule). */
export const DOCTOR_CLOSE_MINUTES_BEFORE = 15;

/** The instant a doctor may start closing a visit (done or no-show). */
export function closeOpensMs(date: string, time: string): number {
  return slotStartMs(date, time) - DOCTOR_CLOSE_MINUTES_BEFORE * 60 * 1000;
}

/** "Today, Fri 18 Dec", "Tomorrow, Sat 19 Dec" or "Mon 21 Dec". */
export function formatDayHeading(date: string, today: string): string {
  const label = formatDayLabel(date);
  if (date === today) return `Today, ${label}`;
  if (date === addDays(today, 1)) return `Tomorrow, ${label}`;
  return label;
}

/** An ISO instant (UTC) as the clinic's calendar day, for example "17 January 2027". */
export function formatClinicDay(iso: string): string {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return "";
  const shifted = new Date(ms + CLINIC_OFFSET_MINUTES * 60 * 1000);
  return `${shifted.getUTCDate()} ${FULL_MONTHS[shifted.getUTCMonth()]} ${shifted.getUTCFullYear()}`;
}

/** An ISO instant (UTC) as clinic wall clock time, for example "6:45 pm". */
export function formatClinicTime(iso: string): string {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return "";
  const shifted = new Date(ms + CLINIC_OFFSET_MINUTES * 60 * 1000);
  return clockLabel(shifted.getUTCHours(), shifted.getUTCMinutes());
}
