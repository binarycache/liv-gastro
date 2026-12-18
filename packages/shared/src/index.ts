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
  /** Medical council number, shown on video consults. */
  registrationNumber?: string | null;
}

/** A clinic section the app shows as a tab, tied to its doctors. */
export interface DepartmentDto {
  id: string;
  name: string;
  shortName: string;
  tagline: string;
  conditions: string[];
  sortOrder: number;
  /** True when online consultations are set up on the server. */
  videoEnabled?: boolean;
  doctors: DoctorDto[];
}

/** A booking is either a visit at the clinic or a video consult. */
export type AppointmentMode = "clinic" | "video";

export interface AppointmentDto {
  id: string;
  doctorId: string;
  slotId: string;
  /** The slot's date and time, nested by GET /api/appointments. */
  slot?: { date: string; time: string } | null;
  patientUserId?: string | null;
  patientName: string;
  patientEmail: string;
  patientPhone: string;
  reason: string;
  status: string;
  mode: AppointmentMode;
  departmentId?: string | null;
  consentAt?: string | null;
  paymentStatus?: string;
  amountPaise?: number;
  createdAt: string;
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
