import Constants from "expo-constants";
// Type-only import: Babel erases it, so Metro never has to bundle the workspace package.
import type { DepartmentDto } from "@livgastro/shared";

export const API_URL =
  process.env.EXPO_PUBLIC_API_URL ||
  Constants.expoConfig?.extra?.apiUrl ||
  "https://liv-gastro.vercel.app";

export type MobileUser = {
  id: string;
  email: string;
  name: string;
  role: string;
  doctorId?: string | null;
};

export type Doctor = {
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
};

/** A clinic section the app shows as a tab, tied to its doctors (GET /api/departments). */
export type Department = DepartmentDto;

export type Plan = {
  id: string;
  name: string;
  description: string;
  price: number;
  durationMonths: number;
  features: string[];
  highlights: string[];
};

export type Slot = {
  id: string;
  doctorId: string;
  date: string;
  time: string;
  booked: boolean;
};

export type Appointment = {
  id: string;
  doctorId: string;
  slotId: string;
  patientName: string;
  patientEmail: string;
  reason: string;
  status: string;
  /** clinic or video. */
  mode?: string;
  departmentId?: string | null;
  /** The slot's date and time, nested by GET /api/appointments. */
  slot?: { date: string; time: string } | null;
  /** When Join becomes active for a video visit (ISO string), else null. */
  videoOpensAt?: string | null;
};

async function request<T>(
  path: string,
  options: RequestInit & { token?: string | null } = {}
): Promise<T> {
  const { token, headers, ...rest } = options;
  const res = await fetch(`${API_URL}${path}`, {
    ...rest,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  doctors: () => request<Doctor[]>("/api/doctors"),
  departments: () => request<Department[]>("/api/departments"),
  doctor: (id: string) => request<Doctor>(`/api/doctors/${id}`),
  slots: (doctorId: string) =>
    request<Slot[]>(`/api/schedules?doctorId=${doctorId}&available=1`),
  plans: () => request<Plan[]>("/api/plans"),
  login: (email: string, password: string) =>
    request<{ token: string; user: MobileUser }>("/api/auth/mobile", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),
  register: async (payload: {
    name: string;
    email: string;
    password: string;
    phone?: string;
  }) => {
    await request("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    return api.login(payload.email, payload.password);
  },
  appointments: (token: string) =>
    request<Appointment[]>("/api/appointments", { token }),
  book: (
    token: string,
    body: { doctorId: string; slotId: string; patientPhone?: string; reason?: string }
  ) =>
    request("/api/appointments", {
      method: "POST",
      token,
      body: JSON.stringify(body),
    }),
  version: () =>
    request<{
      minVersion: string;
      latestVersion: string;
      forceUpdate: boolean;
      message: string;
    }>("/api/mobile/version"),
};

export function formatInr(n: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(n);
}

export const colors = {
  navy: "#002C5D",
  teal: "#39CABB",
  blue: "#3978BE",
  body: "#616161",
  surface: "#FFFFFF",
  muted: "#EEF4F8",
  bg: "#F4F8FB",
};
