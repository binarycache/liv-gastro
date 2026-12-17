export type Role = "PATIENT" | "ADMIN" | "DOCTOR";

export interface DoctorDto {
  id: string;
  name: string;
  specialty: string;
  bio: string;
  experienceYears: number;
  qualifications: string;
  fee: number;
  imageColor: string;
  slug?: string | null;
}

export interface PlanDto {
  id: string;
  name: string;
  description: string;
  price: number;
  durationMonths: number;
  features: string[];
  highlights: string[];
}

export interface ScheduleSlotDto {
  id: string;
  doctorId: string;
  date: string;
  time: string;
  booked: boolean;
}

export function formatInr(n: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(n);
}

export const BRAND = {
  navy: "#002C5D",
  teal: "#39CABB",
  blue: "#3978BE",
  body: "#616161",
  surface: "#FFFFFF",
  surfaceMuted: "#EEF4F8",
} as const;
