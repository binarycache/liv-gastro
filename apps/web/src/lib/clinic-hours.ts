/** Clinic default 30-minute grids from docs/context.md (marketing site). */

export const SHIVAM_TIMES = [
  "08:30",
  "09:00",
  "18:00",
  "18:30",
  "19:00",
  "19:30",
  "20:00",
  "20:30",
] as const;

export const AKANKSHA_TIMES = [
  "18:00",
  "18:30",
  "19:00",
  "19:30",
] as const;

export function timesForDoctorSlug(slug?: string | null): string[] {
  if (slug === "dr-shivam-bajpai") return [...SHIVAM_TIMES];
  if (slug === "dr-akanksha-gupta-bajpai") return [...AKANKSHA_TIMES];
  return ["09:00", "10:30", "12:00", "14:00", "15:30", "17:00"];
}
