import { prisma } from "./prisma";
import type { Prisma } from "@prisma/client";
import type { Doctor, ScheduleSlot, Appointment, Subscription, Plan } from "./types";

function uid(_prefix: string): string {
  return Math.random().toString(36).slice(2, 9);
}
void uid;

/** An appointment as the app lists it, with the slot's date and time. */
export type AppointmentWithSlot = Appointment & {
  slot?: { date: string; time: string } | null;
};

/**
 * Thrown by addAppointment when the patient's account is erased or waiting to
 * be deleted: nothing is booked, and the route answers as for no sign-in.
 */
export class AccountNotActiveError extends Error {
  constructor() {
    super("The account is not active.");
    this.name = "AccountNotActiveError";
  }
}

/**
 * Inside a transaction: the account must be active, checked with a write that
 * locks the user row. The delete request's first write locks the same row, so
 * either the request landed first and this throws AccountNotActiveError, or
 * the caller commits first and the request's sweep cancels what it made.
 */
async function requireActiveAccount(
  tx: Prisma.TransactionClient,
  userId: string
): Promise<void> {
  // Adding 0 changes nothing but takes the row lock; the filter is the check.
  const active = await tx.user.updateMany({
    where: { id: userId, deletionRequestedAt: null, deletionDueAt: null },
    data: { tokenVersion: { increment: 0 } },
  });
  if (active.count === 0) throw new AccountNotActiveError();
}

/** Why an appointment action did not happen. */
export type ActionFailure = "conflict" | "taken";

/**
 * Thrown inside a transaction so the whole action rolls back, then turned into
 * a plain result by the caller. Never reaches the route as an exception.
 */
class ActionError extends Error {
  constructor(readonly reason: ActionFailure, message: string) {
    super(message);
    this.name = "ActionError";
  }
}

export type ActionResult =
  | { ok: true; appointment: Appointment }
  | { ok: false; reason: ActionFailure; message: string };

/** A slot is free or booked; only the conditional update on `booked` may claim it. */
const SLOT_ORDER = [
  { slot: { date: "asc" } },
  { slot: { time: "asc" } },
] as const;

/** The statuses a visit can still act from; anything else is final. */
export const LIVE_STATUSES = ["pending", "confirmed"];

/**
 * Run an appointment action in one transaction. A refusal is thrown inside so
 * every write rolls back, then returned as a plain result: the route never
 * sees an exception and never answers 500 for a lost race.
 */
async function runAction(
  work: (tx: Prisma.TransactionClient) => Promise<Appointment | null>
): Promise<ActionResult> {
  return asResult(() => prisma.$transaction(work));
}

/** Turn a refusal thrown by an action into a plain result; anything else is a real error. */
async function asResult(
  run: () => Promise<Appointment | null>
): Promise<ActionResult> {
  try {
    const appointment = await run();
    if (!appointment) {
      return { ok: false, reason: "conflict", message: "Appointment not found." };
    }
    return { ok: true, appointment };
  } catch (err) {
    if (err instanceof ActionError) {
      return { ok: false, reason: err.reason, message: err.message };
    }
    throw err;
  }
}

/**
 * Cancel a visit inside the caller's transaction: the status moves only from a
 * live state on the slot it still holds, and that slot is freed in the same
 * transaction. This is the only code that frees a slot for a cancelled visit;
 * the cancel route and the account deletion both run it.
 */
async function cancelWithin(
  tx: Prisma.TransactionClient,
  id: string
): Promise<Appointment | null> {
  const appt = await tx.appointment.findUnique({ where: { id } });
  if (!appt) throw new ActionError("conflict", "Appointment not found.");
  const moved = await tx.appointment.updateMany({
    where: { id, slotId: appt.slotId, status: { in: LIVE_STATUSES } },
    data: { status: "cancelled" },
  });
  if (moved.count === 0) {
    throw new ActionError(
      "conflict",
      "This appointment can no longer be cancelled."
    );
  }
  await tx.scheduleSlot.updateMany({
    where: { id: appt.slotId },
    data: { booked: false },
  });
  return tx.appointment.findUnique({ where: { id } });
}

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
    prisma.scheduleSlot.findMany({
      where: doctorId ? { doctorId, closed: false } : { closed: false },
    }),
  getSlot: async (id: string): Promise<ScheduleSlot | null> =>
    prisma.scheduleSlot.findUnique({ where: { id } }),
  /**
   * Add a free slot. A time the doctor removed earlier is still stored as a
   * closed row (visits name it), so adding it again opens that row.
   */
  addSlot: async (
    data: Omit<ScheduleSlot, "id" | "booked" | "closed">
  ): Promise<ScheduleSlot> => {
    const existing = await prisma.scheduleSlot.findUnique({
      where: {
        doctorId_date_time: {
          doctorId: data.doctorId,
          date: data.date,
          time: data.time,
        },
      },
    });
    if (existing?.closed) {
      return prisma.scheduleSlot.update({
        where: { id: existing.id },
        data: { closed: false },
      });
    }
    return prisma.scheduleSlot.create({
      data: { ...data, booked: false, closed: false },
    });
  },
  addSlotsBulk: async (
    items: Array<Omit<ScheduleSlot, "id" | "booked" | "closed">>
  ): Promise<number> => {
    const res = await prisma.scheduleSlot.createMany({
      data: items,
      skipDuplicates: true,
    });
    const reopened =
      items.length === 0
        ? { count: 0 }
        : await prisma.scheduleSlot.updateMany({
            where: {
              closed: true,
              OR: items.map((i) => ({
                doctorId: i.doctorId,
                date: i.date,
                time: i.time,
              })),
            },
            data: { closed: false },
          });
    return res.count + reopened.count;
  },
  /**
   * Remove a free slot the doctor no longer offers. A slot that a visit still
   * names (a cancelled one) cannot be deleted, so it is closed instead: it
   * stays for the record and is never offered or booked again.
   */
  removeSlot: async (id: string): Promise<"deleted" | "closed" | "missing"> => {
    const close = async () => {
      const closed = await prisma.scheduleSlot.updateMany({
        where: { id, booked: false },
        data: { closed: true },
      });
      return closed.count > 0 ? ("closed" as const) : ("missing" as const);
    };
    if (await store.slotHasAppointments(id)) return close();
    const result = await store.deleteSlot(id);
    if (result === "referenced") return close();
    return result === "deleted" ? "deleted" : "missing";
  },
  /**
   * Delete a free slot. A slot that an appointment row still names cannot be
   * deleted (the foreign key refuses it), so say which of the two happened
   * instead of turning both into "not found".
   */
  deleteSlot: async (
    id: string
  ): Promise<"deleted" | "missing" | "referenced"> => {
    try {
      await prisma.scheduleSlot.delete({ where: { id } });
      return "deleted";
    } catch (err) {
      const code = (err as { code?: string }).code;
      if (code === "P2003") return "referenced";
      if (code === "P2025") return "missing";
      throw err;
    }
  },

  // Appointments
  /** Every visit, or one doctor's, earliest slot first with the slot's date and time. */
  getAppointments: async (
    doctorId?: string
  ): Promise<AppointmentWithSlot[]> =>
    prisma.appointment.findMany({
      where: doctorId ? { doctorId } : undefined,
      include: { slot: { select: { date: true, time: true } } },
      orderBy: [...SLOT_ORDER],
    }),
  getPatientAppointments: async (
    userId: string
  ): Promise<AppointmentWithSlot[]> =>
    prisma.appointment.findMany({
      where: { patientUserId: userId },
      include: { slot: { select: { date: true, time: true } } },
      orderBy: { createdAt: "desc" },
    }),
  getAppointment: async (id: string): Promise<Appointment | null> =>
    prisma.appointment.findUnique({ where: { id } }),
  /**
   * Book a slot. The conditional update is the gate: only the request that
   * flips the slot from free to booked may create the appointment, so two
   * patients can never get the same slot. Returns null when it was taken.
   *
   * A booking for a signed-in patient first checks, in the same transaction,
   * that the account is still active, with a write that locks the user row
   * (the delete request's first write locks the same row): either the request
   * landed first and the booking is refused (AccountNotActiveError), or the
   * booking commits first and the request's sweep cancels it.
   */
  addAppointment: async (
    data: Omit<Appointment, "id" | "createdAt" | "status"> & {
      status?: string;
    }
  ): Promise<Appointment | null> => {
    const { slotId, ...rest } = data;
    return prisma.$transaction(async (tx) => {
      if (rest.patientUserId) await requireActiveAccount(tx, rest.patientUserId);
      const claimed = await tx.scheduleSlot.updateMany({
        where: { id: slotId, booked: false, closed: false },
        data: { booked: true },
      });
      if (claimed.count === 0) return null;
      return tx.appointment.create({
        data: { ...rest, slotId, status: data.status ?? "pending" },
      });
    });
  },
  /**
   * Cancel a visit: the status moves only from a live state on the slot it
   * still holds, and that slot is freed in the same transaction. A cancel and
   * a reschedule racing means exactly one of them wins.
   */
  cancelAppointment: async (id: string): Promise<ActionResult> =>
    runAction((tx) => cancelWithin(tx, id)),
  /**
   * The same cancel, run inside a transaction the caller already opened (the
   * account deletion cancels every upcoming visit in one). A refusal comes
   * back as a result and writes nothing, so the caller's transaction goes on.
   */
  cancelAppointmentWithin: async (
    tx: Prisma.TransactionClient,
    id: string
  ): Promise<ActionResult> => asResult(() => cancelWithin(tx, id)),
  /**
   * Move a visit to another slot of the same doctor. The new slot is claimed
   * with the same conditional update as a booking; the old slot is freed only
   * after the claim succeeded, so a failed move leaves everything as it was.
   */
  rescheduleAppointment: async (
    id: string,
    slotId: string
  ): Promise<ActionResult> =>
    runAction(async (tx) => {
      const appt = await tx.appointment.findUnique({ where: { id } });
      if (!appt) throw new ActionError("conflict", "Appointment not found.");
      const claimed = await tx.scheduleSlot.updateMany({
        where: { id: slotId, booked: false, closed: false },
        data: { booked: true },
      });
      if (claimed.count === 0) {
        throw new ActionError("taken", "That slot is already booked.");
      }
      const moved = await tx.appointment.updateMany({
        where: { id, slotId: appt.slotId, status: { in: LIVE_STATUSES } },
        data: { slotId },
      });
      if (moved.count === 0) {
        // Someone else changed the visit first: give the new slot back.
        await tx.scheduleSlot.updateMany({
          where: { id: slotId },
          data: { booked: false },
        });
        throw new ActionError(
          "conflict",
          "This appointment can no longer be moved."
        );
      }
      await tx.scheduleSlot.updateMany({
        where: { id: appt.slotId },
        data: { booked: false },
      });
      return tx.appointment.findUnique({ where: { id } });
    }),
  /**
   * Set a visit to completed or no-show. The slot stays booked: the patient
   * was seen, or the time was held for them.
   */
  finishAppointment: async (
    id: string,
    status: "completed" | "no-show"
  ): Promise<ActionResult> =>
    runAction(async (tx) => {
      const appt = await tx.appointment.findUnique({ where: { id } });
      if (!appt) throw new ActionError("conflict", "Appointment not found.");
      const moved = await tx.appointment.updateMany({
        where: { id, slotId: appt.slotId, status: { in: LIVE_STATUSES } },
        data: { status },
      });
      if (moved.count === 0) {
        throw new ActionError(
          "conflict",
          "This appointment can no longer change."
        );
      }
      return tx.appointment.findUnique({ where: { id } });
    }),
  /** Confirm a pending visit; the admin page's own action. The slot stays booked. */
  confirmAppointment: async (id: string): Promise<ActionResult> =>
    runAction(async (tx) => {
      const appt = await tx.appointment.findUnique({ where: { id } });
      if (!appt) throw new ActionError("conflict", "Appointment not found.");
      const moved = await tx.appointment.updateMany({
        where: { id, slotId: appt.slotId, status: { in: LIVE_STATUSES } },
        data: { status: "confirmed" },
      });
      if (moved.count === 0) {
        throw new ActionError(
          "conflict",
          "This appointment can no longer change."
        );
      }
      return tx.appointment.findUnique({ where: { id } });
    }),
  /** True when any appointment row, cancelled ones included, still names this slot. */
  slotHasAppointments: async (slotId: string): Promise<boolean> => {
    const count = await prisma.appointment.count({ where: { slotId } });
    return count > 0;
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
   * clinic admin makes it active. A request for a signed-in patient first
   * checks, in the same transaction, that the account is still active, the
   * same way a booking does (AccountNotActiveError when it is not).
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
    return prisma.$transaction(async (tx) => {
      if (data.patientUserId) await requireActiveAccount(tx, data.patientUserId);
      return tx.subscription.create({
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
    });
  },

  // Users (auth)
  getUserByEmail: async (email: string) =>
    prisma.user.findUnique({ where: { email: email.toLowerCase() } }),
  getUserById: async (id: string) =>
    prisma.user.findUnique({ where: { id } }),
  /** The signed-in user with their doctor record, for GET /api/me. */
  getUserWithDoctor: async (id: string) =>
    prisma.user.findUnique({ where: { id }, include: { doctor: true } }),
  /** Set a new password and end every mobile token signed before it. */
  updateUserPassword: async (id: string, passwordHash: string) =>
    prisma.user.update({
      where: { id },
      data: { passwordHash, tokenVersion: { increment: 1 } },
    }),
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
