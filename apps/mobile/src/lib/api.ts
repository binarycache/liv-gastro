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
  /** Removed by the doctor but kept for the visits that name it; never shown. */
  closed?: boolean;
};

export type Appointment = {
  id: string;
  doctorId: string;
  slotId: string;
  patientName: string;
  patientEmail: string;
  patientPhone?: string;
  reason: string;
  status: string;
  /** clinic or video. */
  mode?: string;
  departmentId?: string | null;
  /** When the patient agreed to a video consult, else null. */
  consentAt?: string | null;
  /** The slot's date and time, nested by GET /api/appointments. */
  slot?: { date: string; time: string } | null;
  /** When Join becomes active for a video visit (ISO string), else null. */
  videoOpensAt?: string | null;
};

/** What POST /api/consult/token answers: a short-lived pass into one private room. */
export type ConsultPass = {
  url: string;
  token: string;
  roomName: string;
  identity: string;
  expiresAt: string;
};

/**
 * What a sign-in answers. `restored` is true when the account was waiting to be
 * deleted and this sign-in kept it.
 */
export type LoginAnswer = { token: string; user: MobileUser; restored?: boolean };

/** The signed-in user as GET /api/me answers, with the phone when the clinic has it. */
export type Me = MobileUser & { phone?: string | null; doctor?: Doctor | null };

/** What a doctor can do to a visit of their own (PATCH /api/appointments). */
export type DoctorAction = "cancel" | "complete" | "no-show";

/** One slot to create (POST /api/schedules items). */
export type NewSlot = { doctorId: string; date: string; time: string };

/** What the booking flow sends to POST /api/appointments. */
export type BookingRequest = {
  doctorId: string;
  slotId: string;
  departmentId?: string | null;
  mode: "clinic" | "video";
  consent?: boolean;
  reason?: string;
  patientPhone?: string;
};

/**
 * A failed API call, with the HTTP status so a screen can tell a taken slot
 * (409) from a plain refusal. The message is the server's own words.
 */
export class ApiError extends Error {
  readonly status: number;
  /** The server's machine code (for example TOO_EARLY), when it sent one. */
  readonly code?: string;
  /** The whole JSON answer, for the few screens that need more than the message. */
  readonly data?: Record<string, unknown>;

  constructor(message: string, status: number, code?: string, data?: Record<string, unknown>) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.data = data;
  }
}

/** True when the call failed because the slot was taken meanwhile. */
export function isConflict(e: unknown): boolean {
  return e instanceof ApiError && e.status === 409;
}

/** The server's message in plain words, or a fallback for a network failure. */
export function errorText(e: unknown, fallback = "Something went wrong. Please try again."): string {
  if (e instanceof ApiError) return e.message;
  if (e instanceof Error && e.message) return e.message;
  return fallback;
}

async function request<T>(
  path: string,
  options: RequestInit & { token?: string | null } = {}
): Promise<T> {
  const { token, headers, ...rest } = options;
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      ...rest,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
    });
  } catch {
    throw new ApiError("Could not reach the clinic. Check your connection and try again.", 0);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const body = data as { error?: string; code?: string };
    throw new ApiError(
      body.error || `Request failed (${res.status})`,
      res.status,
      typeof body.code === "string" ? body.code : undefined,
      data as Record<string, unknown>
    );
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
    request<LoginAnswer>("/api/auth/mobile", {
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
  me: (token: string) => request<Me>("/api/me", { token }),
  book: (token: string, body: BookingRequest) =>
    request<Appointment>("/api/appointments", {
      method: "POST",
      token,
      body: JSON.stringify(body),
    }),
  cancelAppointment: (token: string, id: string) =>
    request<Appointment>("/api/appointments", {
      method: "PATCH",
      token,
      body: JSON.stringify({ id, action: "cancel" }),
    }),
  rescheduleAppointment: (token: string, id: string, slotId: string) =>
    request<Appointment>("/api/appointments", {
      method: "PATCH",
      token,
      body: JSON.stringify({ id, action: "reschedule", slotId }),
    }),
  /** Close or cancel a visit of the signed-in doctor. */
  doctorAction: (token: string, id: string, action: DoctorAction) =>
    request<Appointment>("/api/appointments", {
      method: "PATCH",
      token,
      body: JSON.stringify({ id, action }),
    }),
  /** Every slot of a doctor, free and booked, past and future. */
  doctorSlots: (doctorId: string) =>
    request<Slot[]>(`/api/schedules?doctorId=${encodeURIComponent(doctorId)}`),
  addSlots: (token: string, items: NewSlot[]) =>
    request<{ created: number }>("/api/schedules", {
      method: "POST",
      token,
      body: JSON.stringify({ items }),
    }),
  deleteSlot: (token: string, id: string) =>
    request<{ success: boolean }>(`/api/schedules?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
      token,
    }),
  /** Ask to delete the signed-in patient's account; answers the day it will be erased (ISO). */
  deleteAccount: (token: string, password: string) =>
    request<{ deletionDueAt: string }>("/api/account/delete", {
      method: "POST",
      token,
      body: JSON.stringify({ password }),
    }),
  changePassword: (token: string, currentPassword: string, newPassword: string) =>
    request<{ success: boolean; token?: string }>("/api/auth/password", {
      method: "POST",
      token,
      body: JSON.stringify({ currentPassword, newPassword }),
    }),
  consultToken: (token: string, appointmentId: string) =>
    request<ConsultPass>("/api/consult/token", {
      method: "POST",
      token,
      body: JSON.stringify({ appointmentId }),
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

// The colours live in the theme file with the type; kept here for older imports.
export { colors } from "./theme";
