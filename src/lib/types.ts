export type Specialty = string;

export const SPECIALTIES: string[] = [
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
  createdAt: string | Date;
}
