/** The longest reason a patient can give for a visit (the server refuses more). */
export const REASON_MAX_LENGTH = 500;

const PHONE_PATTERN = /^\+?[0-9]{7,15}$/;

/**
 * The phone as the clinic stores it (spaces and dashes removed), "" when none
 * was given, or null when it is not a phone: 7 to 15 digits, an optional + first.
 */
export function cleanPhone(value: string): string | null {
  const cleaned = value.replace(/[\s-]/g, "");
  if (cleaned === "") return "";
  return PHONE_PATTERN.test(cleaned) ? cleaned : null;
}

export const PHONE_HELP = "Enter a phone number with 7 to 15 digits, and a + first if it has a country code.";
