import { prisma } from "./prisma";
import type { Doctor, ScheduleSlot, Appointment, Subscription, Plan } from "./types";

function uid(_prefix: string): string {
  return Math.random().toString(36).slice(2, 9);
}
void uid;

export const store = {
  // Plans
  getPlans: async (): Promise<Plan[]> =>
    prisma.plan.findMany({ orderBy: { price: "asc" } }),
  getPlan: async (id: string): Promise<Plan | null> =>
    prisma.plan.findUnique({ where: { id } }),

  // Doctors
  getDoctors: async (): Promise<Doctor[]> => prisma.doctor.findMany(),
  getDoctor: async (id: string): Promise<Doctor | null> =>
    prisma.doctor.findUnique({ where: { id } }),
  addDoctor: async (data: Omit<Doctor, "id">): Promise<Doctor> =>
    prisma.doctor.create({ data }),
  updateDoctor: async (
    id: string,
    data: Partial<Doctor>
  ): Promise<Doctor | null> => {
    try {
      return await prisma.doctor.update({ where: { id }, data });
    } catch {
      return null;
    }
  },
  deleteDoctor: async (id: string): Promise<boolean> => {
    try {
      await prisma.doctor.delete({ where: { id } });
      return true;
    } catch {
      return false;
    }
  },

  // Schedules
  getSlots: async (doctorId?: string): Promise<ScheduleSlot[]> =>
    prisma.scheduleSlot.findMany(doctorId ? { where: { doctorId } } : undefined),
  getSlot: async (id: string): Promise<ScheduleSlot | null> =>
    prisma.scheduleSlot.findUnique({ where: { id } }),
  addSlot: async (
    data: Omit<ScheduleSlot, "id" | "booked">
  ): Promise<ScheduleSlot> =>
    prisma.scheduleSlot.create({ data: { ...data, booked: false } }),
  addSlotsBulk: async (
    items: Array<Omit<ScheduleSlot, "id" | "booked">>
  ): Promise<number> => {
    const res = await prisma.scheduleSlot.createMany({
      data: items,
      skipDuplicates: true,
    });
    return res.count;
  },
  deleteSlot: async (id: string): Promise<boolean> => {
    try {
      await prisma.scheduleSlot.delete({ where: { id } });
      return true;
    } catch {
      return false;
    }
  },

  // Appointments
  getAppointments: async (doctorId?: string): Promise<Appointment[]> =>
    prisma.appointment.findMany(
      doctorId ? { where: { doctorId } } : undefined
    ),
  getPatientAppointments: async (userId: string): Promise<Appointment[]> =>
    prisma.appointment.findMany({
      where: { patientUserId: userId },
      orderBy: { createdAt: "desc" },
    }),
  getAppointment: async (id: string): Promise<Appointment | null> =>
    prisma.appointment.findUnique({ where: { id } }),
  /**
   * Book a slot. The conditional update is the gate: only the request that
   * flips the slot from free to booked may create the appointment, so two
   * patients can never get the same slot. Returns null when it was taken.
   */
  addAppointment: async (
    data: Omit<Appointment, "id" | "createdAt" | "status"> & {
      status?: string;
    }
  ): Promise<Appointment | null> => {
    const { slotId, ...rest } = data;
    return prisma.$transaction(async (tx) => {
      const claimed = await tx.scheduleSlot.updateMany({
        where: { id: slotId, booked: false },
        data: { booked: true },
      });
      if (claimed.count === 0) return null;
      return tx.appointment.create({
        data: { ...rest, slotId, status: data.status ?? "pending" },
      });
    });
  },
  updateAppointmentStatus: async (
    id: string,
    status: string
  ): Promise<Appointment | null> => {
    const existing = await prisma.appointment.findUnique({ where: { id } });
    if (!existing) return null;
    return prisma.$transaction(async (tx) => {
      const appt = await tx.appointment.update({
        where: { id },
        data: { status },
      });
      if (status === "cancelled") {
        await tx.scheduleSlot.update({
          where: { id: appt.slotId },
          data: { booked: false },
        });
      }
      return appt;
    });
  },

  // Subscriptions
  getSubscriptions: async (): Promise<Subscription[]> =>
    prisma.subscription.findMany(),
  getPatientSubscriptions: async (userId: string): Promise<Subscription[]> =>
    prisma.subscription.findMany({
      where: { patientUserId: userId },
      orderBy: { createdAt: "desc" },
    }),
  /** A pending or active subscription of this patient for this plan, if any. */
  getOpenSubscription: async (
    patientUserId: string,
    planId: string
  ): Promise<Subscription | null> =>
    prisma.subscription.findFirst({
      where: {
        patientUserId,
        planId,
        status: { in: ["pending", "active"] },
      },
    }),
  /**
   * Record a plan request. It starts pending and unpaid; only payment or the
   * clinic admin makes it active.
   */
  addSubscription: async (
    data: Omit<
      Subscription,
      "id" | "createdAt" | "startDate" | "endDate" | "status"
    > & { status?: string }
  ): Promise<Subscription> => {
    const now = new Date();
    const end = new Date(now);
    end.setFullYear(now.getFullYear() + 1);
    return prisma.subscription.create({
      data: {
        planId: data.planId,
        planName: data.planName,
        patientUserId: data.patientUserId ?? null,
        patientName: data.patientName,
        patientEmail: data.patientEmail,
        patientPhone: data.patientPhone,
        price: data.price,
        startDate: now.toISOString().slice(0, 10),
        endDate: end.toISOString().slice(0, 10),
        status: data.status ?? "pending",
        paymentStatus: data.paymentStatus ?? "unpaid",
        amountPaise: data.amountPaise ?? data.price * 100,
      },
    });
  },

  // Users (auth)
  getUserByEmail: async (email: string) =>
    prisma.user.findUnique({ where: { email: email.toLowerCase() } }),
  getUserById: async (id: string) =>
    prisma.user.findUnique({ where: { id } }),
  createUser: async (data: {
    email: string;
    name: string;
    passwordHash?: string | null;
    role?: string;
    phone?: string;
    doctorId?: string | null;
    image?: string | null;
  }) =>
    prisma.user.create({
      data: {
        email: data.email.toLowerCase(),
        name: data.name,
        passwordHash: data.passwordHash ?? null,
        role: data.role ?? "PATIENT",
        phone: data.phone,
        doctorId: data.doctorId ?? null,
        image: data.image ?? null,
      },
    }),
  updateUser: async (
    id: string,
    data: Partial<{
      name: string;
      phone: string | null;
      image: string | null;
      role: string;
      doctorId: string | null;
    }>
  ) => {
    try {
      return await prisma.user.update({ where: { id }, data });
    } catch {
      return null;
    }
  },
};
