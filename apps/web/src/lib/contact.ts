/** The longest reason a patient can give for a visit. */
export const REASON_MAX_LENGTH = 500;

const PHONE_PATTERN = /^\+?[0-9]{7,15}$/;

export const PHONE_ERROR =
  "Enter a phone number with 7 to 15 digits, with an optional + at the start.";

/**
 * A phone number as it is stored: spaces and dashes removed, then 7 to 15
 * digits with an optional leading +. An empty or missing phone is allowed (the
 * website and the app book without one). Returns null when it is not a phone.
 */
export function normalizePhone(value: unknown): string | null {
  if (value === undefined || value === null) return "";
  if (typeof value !== "string") return null;
  const cleaned = value.replace(/[\s-]/g, "");
  if (cleaned === "") return "";
  return PHONE_PATTERN.test(cleaned) ? cleaned : null;
}

/** The reason trimmed, or null when it is longer than the limit. */
export function normalizeReason(value: unknown): string | null {
  const text = typeof value === "string" ? value.trim() : "";
  return text.length > REASON_MAX_LENGTH ? null : text;
}

export const REASON_ERROR =
  "The reason can be at most " + REASON_MAX_LENGTH + " characters.";
