import { seed } from "./seed";
import type {
  Doctor,
  ScheduleSlot,
  Appointment,
  Subscription,
  Plan,
} from "./types";

interface DB {
  plans: Plan[];
  doctors: Doctor[];
  slots: ScheduleSlot[];
  appointments: Appointment[];
  subscriptions: Subscription[];
}

const globalForDb = globalThis as unknown as { __db?: DB };

function freshDb(): DB {
  const s = seed();
  return {
    plans: s.plans,
    doctors: s.doctors,
    slots: s.slots,
    appointments: s.appointments,
    subscriptions: s.subscriptions,
  };
}

const db: DB = globalForDb.__db ?? (globalForDb.__db = freshDb());

function uid(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}`;
}

export const store = {
  // Plans
  getPlans: () => db.plans,
  getPlan: (id: string) => db.plans.find((p) => p.id === id),

  // Doctors
  getDoctors: () => db.doctors,
  getDoctor: (id: string) => db.doctors.find((d) => d.id === id),
  addDoctor: (data: Omit<Doctor, "id">): Doctor => {
    const doc: Doctor = { ...data, id: uid("doc") };
    db.doctors.push(doc);
    return doc;
  },
  updateDoctor: (id: string, data: Partial<Doctor>): Doctor | undefined => {
    const idx = db.doctors.findIndex((d) => d.id === id);
    if (idx === -1) return undefined;
    db.doctors[idx] = { ...db.doctors[idx], ...data, id };
    return db.doctors[idx];
  },
  deleteDoctor: (id: string): boolean => {
    const before = db.doctors.length;
    db.doctors = db.doctors.filter((d) => d.id !== id);
    db.slots = db.slots.filter((s) => s.doctorId !== id);
    return db.doctors.length < before;
  },

  // Schedules
  getSlots: (doctorId?: string) =>
    doctorId ? db.slots.filter((s) => s.doctorId === doctorId) : db.slots,
  getSlot: (id: string) => db.slots.find((s) => s.id === id),
  addSlot: (data: Omit<ScheduleSlot, "id" | "booked">): ScheduleSlot => {
    const slot: ScheduleSlot = { ...data, id: uid("slot"), booked: false };
    db.slots.push(slot);
    return slot;
  },
  addSlotsBulk: (
    items: Array<Omit<ScheduleSlot, "id" | "booked">>
  ): ScheduleSlot[] => {
    const created: ScheduleSlot[] = [];
    for (const item of items) {
      const exists = db.slots.some(
        (s) =>
          s.doctorId === item.doctorId &&
          s.date === item.date &&
          s.time === item.time
      );
      if (!exists) created.push(store.addSlot(item));
    }
    return created;
  },
  deleteSlot: (id: string): boolean => {
    const before = db.slots.length;
    db.slots = db.slots.filter((s) => s.id !== id);
    return db.slots.length < before;
  },

  // Appointments
  getAppointments: (doctorId?: string) =>
    doctorId
      ? db.appointments.filter((a) => a.doctorId === doctorId)
      : db.appointments,
  getAppointment: (id: string) =>
    db.appointments.find((a) => a.id === id),
  addAppointment: (
    data: Omit<Appointment, "id" | "createdAt" | "status"> & {
      status?: Appointment["status"];
    }
  ): Appointment => {
    const appt: Appointment = {
      ...data,
      status: data.status ?? "pending",
      id: uid("appt"),
      createdAt: new Date().toISOString(),
    };
    db.appointments.push(appt);
    const slot = db.slots.find((s) => s.id === data.slotId);
    if (slot) slot.booked = true;
    return appt;
  },
  updateAppointmentStatus: (
    id: string,
    status: Appointment["status"]
  ): Appointment | undefined => {
    const appt = db.appointments.find((a) => a.id === id);
    if (!appt) return undefined;
    appt.status = status;
    if (status === "cancelled") {
      const slot = db.slots.find((s) => s.id === appt.slotId);
      if (slot) slot.booked = false;
    }
    return appt;
  },

  // Subscriptions
  getSubscriptions: () => db.subscriptions,
  addSubscription: (
    data: Omit<
      Subscription,
      "id" | "createdAt" | "status" | "startDate" | "endDate"
    >
  ): Subscription => {
    const now = new Date();
    const end = new Date(now);
    end.setFullYear(now.getFullYear() + 1);
    const sub: Subscription = {
      ...data,
      startDate: now.toISOString().slice(0, 10),
      endDate: end.toISOString().slice(0, 10),
      status: "active",
      id: uid("sub"),
      createdAt: now.toISOString(),
    };
    db.subscriptions.push(sub);
    return sub;
  },
};
