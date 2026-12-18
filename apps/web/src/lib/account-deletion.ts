import type { Prisma } from "@prisma/client";
import { prisma } from "./prisma";
import { slotStart } from "./slot-time";
import { LIVE_STATUSES, store } from "./store";

/**
 * Account deletion, in one place. A patient asks; the account is pending for
 * 30 days (they can keep it by signing in again); the daily purge then erases
 * it. The visit and plan records stay 365 days with no login attached, then
 * go too. Every writer (the request route, the sign-in routes, the purge)
 * goes through the functions below, and each takes the clock as an argument
 * so a test can set the time.
 */

/** Days a patient has to change their mind. */
export const GRACE_DAYS = 30;
/** Days a visit or plan record is kept after the visit date or plan end date. */
export const RECORD_RETENTION_DAYS = 365;

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * A request or an erase runs a few queries per visit and plan row, so the
 * transaction gets longer than Prisma's 5 second default.
 */
const TRANSACTION_OPTIONS = { maxWait: 10_000, timeout: 30_000 };

/** Where an account is in its life; an erased account has no row. */
export type AccountState = "active" | "pending" | "erased";

type DeletionDates = {
  deletionRequestedAt?: Date | null;
  deletionDueAt?: Date | null;
};

/**
 * The state of a user row (null for no row). Either date set counts as
 * pending, so a half-written row is signed out rather than treated as active.
 */
export function accountState(row: DeletionDates | null | undefined): AccountState {
  if (!row) return "erased";
  return row.deletionRequestedAt || row.deletionDueAt ? "pending" : "active";
}

/** The date the grace period ends for a request made at `requestedAt`. */
export function dueDateFor(requestedAt: Date): Date {
  return new Date(requestedAt.getTime() + GRACE_DAYS * DAY_MS);
}

/** True when the account is pending and its grace period has ended. */
export function isDue(row: DeletionDates, now: Date): boolean {
  return Boolean(row.deletionDueAt) && row.deletionDueAt!.getTime() <= now.getTime();
}

/**
 * When a record goes: the day of the visit or plan end ("YYYY-MM-DD") plus 365
 * days. A date that cannot be read keeps the record 365 days from `now`
 * instead, so it is never erased early.
 */
export function retainUntilFor(day: string, now: Date): Date {
  const start = Date.parse(String(day).slice(0, 10) + "T00:00:00.000Z");
  const base = Number.isNaN(start) ? now.getTime() : start;
  return new Date(base + RECORD_RETENTION_DAYS * DAY_MS);
}

export type DeletionRequestResult =
  | { ok: true; deletionDueAt: Date }
  | { ok: false; reason: "not-found" | "not-patient" };

/**
 * Start the grace period for a patient, all in one transaction: both dates,
 * every device signed out (the token version rises), every upcoming visit
 * cancelled through the one cancel path (its slot is free again; a paid visit
 * keeps its payment status), and every unpaid plan request cancelled.
 *
 * The first write is the guard: it changes the row only while no request is
 * pending, so two requests at once raise the token version once, and a second
 * request changes nothing and gets the same date back.
 */
export async function requestAccountDeletion(
  userId: string,
  now: Date
): Promise<DeletionRequestResult> {
  const dueAt = dueDateFor(now);
  return prisma.$transaction(async (tx): Promise<DeletionRequestResult> => {
    const claimed = await tx.user.updateMany({
      where: { id: userId, role: "PATIENT", deletionRequestedAt: null },
      data: {
        deletionRequestedAt: now,
        deletionDueAt: dueAt,
        tokenVersion: { increment: 1 },
      },
    });
    const row = await tx.user.findUnique({ where: { id: userId } });
    if (!row) return { ok: false, reason: "not-found" };
    if (row.role !== "PATIENT") return { ok: false, reason: "not-patient" };
    if (claimed.count === 0) {
      return {
        ok: true,
        deletionDueAt:
          row.deletionDueAt ?? dueDateFor(row.deletionRequestedAt ?? now),
      };
    }
    await cancelUpcomingVisits(tx, userId, now);
    await cancelUnpaidPlans(tx, userId);
    return { ok: true, deletionDueAt: dueAt };
  }, TRANSACTION_OPTIONS);
}

/** Cancel the patient's plan requests that are still pending and unpaid. */
async function cancelUnpaidPlans(
  tx: Prisma.TransactionClient,
  userId: string
): Promise<void> {
  await tx.subscription.updateMany({
    where: {
      patientUserId: userId,
      status: "pending",
      paymentStatus: { not: "paid" },
    },
    data: { status: "cancelled" },
  });
}

/**
 * Thrown when a visit is still live and ahead after every try to cancel it (a
 * rare race with the clinic). It rolls the transaction back; the request route
 * answers 409 so the patient can simply try again.
 */
export class VisitStillLiveError extends Error {
  constructor() {
    super("A visit of the account could not be cancelled.");
    this.name = "VisitStillLiveError";
  }
}

/** How many times a refused cancel is read again and tried again. */
const CANCEL_TRIES = 3;

type VisitWithSlot = {
  id: string;
  status: string;
  slot?: { date: string; time: string } | null;
};

/**
 * A visit that is still live and has not started (slot date and time are
 * clinic time). A time that cannot be read counts as ahead: no live visit may
 * remain.
 */
function isLiveAndAhead(visit: VisitWithSlot, now: Date): boolean {
  if (!LIVE_STATUSES.includes(visit.status)) return false;
  const start = visit.slot
    ? slotStart(visit.slot.date, visit.slot.time).getTime()
    : Number.NaN;
  return Number.isNaN(start) || start >= now.getTime();
}

/**
 * Cancel one visit through the store's cancel, so the slot is freed by the
 * same code as an ordinary cancel. A refused cancel means someone changed the
 * visit since it was read (the clinic moved it to another slot, say): read it
 * again and, while it is still live and ahead, cancel it again. A visit that
 * is no longer live or has started is left alone. If it is still live and
 * ahead after the tries, the error rolls the caller's transaction back, so a
 * live visit never survives a request or an erase.
 */
async function cancelWhileLive(
  tx: Prisma.TransactionClient,
  first: VisitWithSlot,
  now: Date
): Promise<void> {
  let visit = first;
  for (let attempt = 0; attempt < CANCEL_TRIES; attempt += 1) {
    if (!isLiveAndAhead(visit, now)) return;
    const result = await store.cancelAppointmentWithin(tx, visit.id);
    if (result.ok) return;
    const again = await tx.appointment.findUnique({
      where: { id: visit.id },
      include: { slot: { select: { date: true, time: true } } },
    });
    if (!again) return;
    visit = again;
  }
  if (isLiveAndAhead(visit, now)) {
    throw new VisitStillLiveError();
  }
}

/**
 * Cancel the patient's visits that have not started. A visit that someone
 * else changed in the meantime is no longer live and is left alone.
 */
async function cancelUpcomingVisits(
  tx: Prisma.TransactionClient,
  userId: string,
  now: Date
): Promise<void> {
  const live = await tx.appointment.findMany({
    where: { patientUserId: userId, status: { in: LIVE_STATUSES } },
    include: { slot: { select: { date: true, time: true } } },
  });
  for (const visit of live) {
    await cancelWhileLive(tx, visit, now);
  }
}

/**
 * Keep the account: clear both dates. Called only after the person proved who
 * they are (the right password, or Google). True when the account was pending.
 */
export async function restoreAccountIfPending(userId: string): Promise<boolean> {
  const restored = await prisma.user.updateMany({
    where: {
      id: userId,
      OR: [
        { deletionRequestedAt: { not: null } },
        { deletionDueAt: { not: null } },
      ],
    },
    data: { deletionRequestedAt: null, deletionDueAt: null },
  });
  return restored.count > 0;
}

/** What a sign-in that proved who the person is does with the account. */
export type KeepAccount = { ok: true; restored: boolean } | { ok: false };

/**
 * The one step every sign-in takes after the password (or Google) proved who
 * the person is: an active account is kept as it is; a pending one is kept by
 * clearing both dates. When nothing was restored, the row is read again: if the
 * purge erased the account since it was read, the sign-in is refused like an
 * unknown account (the caller answers what it answers for a wrong password).
 * One that someone else restored a moment ago is simply active.
 */
export async function keepAccountOnSignIn(
  row: DeletionDates & { id: string }
): Promise<KeepAccount> {
  if (accountState(row) !== "pending") return { ok: true, restored: false };
  if (await restoreAccountIfPending(row.id)) return { ok: true, restored: true };
  const current = await store.getUserById(row.id);
  return accountState(current) === "active"
    ? { ok: true, restored: false }
    : { ok: false };
}

export type PurgeCounts = {
  erasedAccounts: number;
  erasedVisits: number;
  erasedPlans: number;
};

/** Thrown inside an erase transaction to roll it back when the account is no longer due. */
class NotDue extends Error {}

/**
 * Erase one due patient in its own transaction: their live upcoming visits and
 * pending unpaid plan requests are cancelled, their visit and plan rows lose the login and get retainUntil, then
 * the user row goes. The last write only
 * deletes a row that is still a patient and still due, so a person who signed
 * in again a moment ago keeps the account and the whole transaction rolls back.
 * True when the account was erased.
 */
async function eraseAccount(id: string, now: Date): Promise<boolean> {
  try {
    await prisma.$transaction(async (tx) => {
      const row = await tx.user.findUnique({ where: { id } });
      if (!row || row.role !== "PATIENT" || !isDue(row, now)) throw new NotDue();

      // Any visit still live and ahead (one that slipped in after the request)
      // is cancelled through the one cancel path before the account goes, so
      // its slot is free again and no live visit is left without a patient.
      await cancelUpcomingVisits(tx, id, now);
      // The same for a plan request still pending and unpaid.
      await cancelUnpaidPlans(tx, id);

      const visits = await tx.appointment.findMany({
        where: { patientUserId: id },
        include: { slot: { select: { date: true } } },
      });
      for (const visit of visits) {
        await tx.appointment.update({
          where: { id: visit.id },
          data: {
            patientUserId: null,
            retainUntil: retainUntilFor(visit.slot?.date ?? "", now),
          },
        });
      }
      const plans = await tx.subscription.findMany({
        where: { patientUserId: id },
      });
      for (const plan of plans) {
        await tx.subscription.update({
          where: { id: plan.id },
          data: {
            patientUserId: null,
            retainUntil: retainUntilFor(plan.endDate, now),
          },
        });
      }

      const gone = await tx.user.deleteMany({
        where: { id, role: "PATIENT", deletionDueAt: { lte: now } },
      });
      if (gone.count !== 1) throw new NotDue();
    }, TRANSACTION_OPTIONS);
    return true;
  } catch (err) {
    if (err instanceof NotDue) return false;
    // Never the error text or the account: both can carry patient data.
    const code = (err as { code?: unknown } | null)?.code;
    console.error(
      "purge-accounts: one account could not be erased",
      typeof code === "string" ? code : "unknown"
    );
    return false;
  }
}

/**
 * The daily purge. Erases every patient whose grace period has ended, one
 * transaction each so one failure leaves the others alone, then deletes the
 * visit and plan records whose retention date has passed. Only rows with a
 * retainUntil are ever selected: a booking made without an account has none
 * and is never touched. Running it again straight away changes nothing.
 */
export async function purgeAccounts(now: Date): Promise<PurgeCounts> {
  const due = await prisma.user.findMany({
    where: { role: "PATIENT", deletionDueAt: { lte: now } },
    select: { id: true },
  });
  let erasedAccounts = 0;
  for (const { id } of due) {
    if (await eraseAccount(id, now)) erasedAccounts += 1;
  }

  const visits = await prisma.appointment.deleteMany({
    where: { patientUserId: null, retainUntil: { lte: now } },
  });
  const plans = await prisma.subscription.deleteMany({
    where: { patientUserId: null, retainUntil: { lte: now } },
  });
  return {
    erasedAccounts,
    erasedVisits: visits.count,
    erasedPlans: plans.count,
  };
}
