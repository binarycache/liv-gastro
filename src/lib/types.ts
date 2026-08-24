export type Specialty =
  | "General Physician"
  | "Cardiologist"
  | "Pediatrician"
  | "Dermatologist"
  | "Gynecologist"
  | "Gastroenterologist"
  | "ENT Specialist"
  | "Orthopedic";

export const SPECIALTIES: Specialty[] = [
  "General Physician",
  "Cardiologist",
  "Pediatrician",
  "Dermatologist",
  "Gynecologist",
  "Gastroenterologist",
  "ENT Specialist",
  "Orthopedic",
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
}

export interface ScheduleSlot {
  id: string;
  doctorId: string;
  date: string; // ISO date YYYY-MM-DD
  time: string; // HH:mm
  booked: boolean;
}

export type AppointmentStatus = "pending" | "confirmed" | "cancelled";

export interface Appointment {
  id: string;
  doctorId: string;
  slotId: string;
  patientName: string;
  patientEmail: string;
  patientPhone: string;
  reason: string;
  status: AppointmentStatus;
  createdAt: string;
}

export type PlanType = "health-checkup" | "vaccination";

export interface Plan {
  id: PlanType;
  name: string;
  description: string;
  price: number;
  durationMonths: number;
  features: string[];
  highlights: string[];
}

export type SubscriptionStatus = "active" | "expired" | "cancelled";

export interface Subscription {
  id: string;
  planId: PlanType;
  planName: string;
  patientName: string;
  patientEmail: string;
  patientPhone: string;
  price: number;
  startDate: string;
  endDate: string;
  status: SubscriptionStatus;
  createdAt: string;
}
