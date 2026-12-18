export type Specialty = string;

export const SPECIALTIES: string[] = [
  "Hepatologist & Interventional Gastroenterologist",
  "Consulting Physician & Diabetologist",
  "Gastroenterologist",
  "General Physician",
  "Diabetologist",
];

export interface Doctor {
  id: string;
  name: string;
  specialty: Specialty;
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
export interface Department {
  id: string;
  name: string;
  shortName: string;
  tagline: string;
  conditions: string[];
  sortOrder: number;
  doctors: Doctor[];
}

/** A booking is either a visit at the clinic or a video consult. */
export type AppointmentMode = string; // clinic | video

export interface ScheduleSlot {
  id: string;
  doctorId: string;
  date: string; // ISO date YYYY-MM-DD
  time: string; // HH:mm
  booked: boolean;
  /** Removed by the doctor but kept for the visits that name it. */
  closed?: boolean;
}

export type AppointmentStatus = string;

export interface Appointment {
  id: string;
  doctorId: string;
  slotId: string;
  patientUserId?: string | null;
  patientName: string;
  patientEmail: string;
  patientPhone: string;
  reason: string;
  status: AppointmentStatus;
  /** clinic (default) or video. */
  mode?: AppointmentMode;
  /** The section the booking was made in, if any. */
  departmentId?: string | null;
  /** When the patient agreed to a video consult. */
  consentAt?: string | Date | null;
  paymentStatus?: string;
  amountPaise?: number;
  razorpayOrderId?: string | null;
  razorpayPaymentId?: string | null;
  createdAt: string | Date;
}

export type PlanType = string;

export interface Plan {
  id: PlanType;
  name: string;
  description: string;
  price: number;
  durationMonths: number;
  features: string[];
  highlights: string[];
}

export type SubscriptionStatus = string;

export interface Subscription {
  id: string;
  planId: PlanType;
  planName: string;
  patientUserId?: string | null;
  patientName: string;
  patientEmail: string;
  patientPhone: string;
  price: number;
  startDate: string;
  endDate: string;
  status: SubscriptionStatus;
  paymentStatus?: string;
  amountPaise?: number;
  createdAt: string | Date;
}
