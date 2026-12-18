import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { AccountNotActiveError, store, type ActionResult } from "@/lib/store";
import { getRequestUser, type MobileUser } from "@/lib/mobile-auth";
import { isPast, minutesUntil } from "@/lib/slot-time";
import { withVideoOpensAt } from "@/lib/video-consult";
import {
  PHONE_ERROR,
  REASON_ERROR,
  normalizePhone,
  normalizeReason,
} from "@/lib/contact";

export const dynamic = "force-dynamic";

/** A booking is either a visit at the clinic or a video consult. */
const MODES = ["clinic", "video"];

/** The actions a visit accepts from the app. */
const ACTIONS = ["cancel", "reschedule", "complete", "no-show"] as const;
type Action = (typeof ACTIONS)[number] | "confirm";

/** The admin page still sends {id, status}; map it to the matching action. */
const STATUS_ACTIONS: Record<string, Action> = {
  cancelled: "cancel",
  confirmed: "confirm",
  completed: "complete",
  "no-show": "no-show",
};

/** A doctor may close a visit from 15 minutes before it starts. */
const DOCTOR_WINDOW_MINUTES = 15;

/** The statuses a visit can still act from; anything else is final. */
const LIVE_STATUSES = ["pending", "confirmed"];

function isAction(value: unknown): value is (typeof ACTIONS)[number] {
  return (
    typeof value === "string" && (ACTIONS as readonly string[]).includes(value)
  );
}

/** A non-empty string, or null. */
function readString(value: unknown): string | null {
  return typeof value === "string" && value ? value : null;
}

/** Turn a store result into the response the app expects. */
function actionResponse(result: ActionResult) {
  if (result.ok) return NextResponse.json(result.appointment);
  return NextResponse.json({ error: result.message }, { status: 409 });
}

export async function GET(req: Request) {
  const user = await getRequestUser(req);
  if (!user) {
    return NextResponse.json({ error: "Login required." }, { status: 401 });
  }
  if (user.role === "ADMIN") {
    const appointments = await store.getAppointments();
    return NextResponse.json(appointments.map(withVideoOpensAt));
  }
  if (user.role === "DOCTOR") {
    if (!user.doctorId) {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }
    const appointments = await store.getAppointments(user.doctorId);
    return NextResponse.json(appointments.map(withVideoOpensAt));
  }
  if (user.role === "PATIENT") {
    const appointments = await store.getPatientAppointments(user.id);
    return NextResponse.json(appointments.map(withVideoOpensAt));
  }
  return NextResponse.json({ error: "Forbidden." }, { status: 403 });
}

export async function POST(req: Request) {
  const user = await getRequestUser(req);
  if (!user || user.role !== "PATIENT") {
    return NextResponse.json(
      { error: "Please log in as a patient to book an appointment." },
      { status: 401 }
    );
  }

  const body = await req.json().catch(() => ({}));
  const doctorId = typeof body?.doctorId === "string" ? body.doctorId : "";
  const slotId = typeof body?.slotId === "string" ? body.slotId : "";

  // The section is optional: the website books without one.
  const departmentId =
    typeof body?.departmentId === "string" && body.departmentId
      ? body.departmentId
      : null;
  // A booking without a mode is a clinic visit, as the website sends today.
  const mode = body?.mode === undefined || body?.mode === null ? "clinic" : body.mode;
  const consent = body?.consent === true;
  const patientPhone = normalizePhone(body?.patientPhone);
  const reason = normalizeReason(body?.reason);

  if (!doctorId || !slotId) {
    return NextResponse.json(
      { error: "doctorId and slotId are required." },
      { status: 400 }
    );
  }

  if (patientPhone === null) {
    return NextResponse.json({ error: PHONE_ERROR }, { status: 400 });
  }
  if (reason === null) {
    return NextResponse.json({ error: REASON_ERROR }, { status: 400 });
  }

  if (typeof mode !== "string" || !MODES.includes(mode)) {
    return NextResponse.json(
      { error: "mode must be clinic or video." },
      { status: 400 }
    );
  }

  const slot = await store.getSlot(slotId);
  if (!slot || slot.closed) {
    return NextResponse.json({ error: "Slot not found." }, { status: 404 });
  }
  if (slot.doctorId !== doctorId) {
    return NextResponse.json(
      { error: "This slot belongs to another doctor." },
      { status: 400 }
    );
  }
  if (isPast(slot.date, slot.time)) {
    return NextResponse.json(
      { error: "This slot is in the past." },
      { status: 400 }
    );
  }

  if (departmentId) {
    const link = await prisma.doctorDepartment.findFirst({
      where: { doctorId, departmentId },
    });
    if (!link) {
      return NextResponse.json(
        { error: "This doctor does not work in that section." },
        { status: 400 }
      );
    }
  }

  if (mode === "video" && !consent) {
    return NextResponse.json(
      { error: "Please agree to the video consult to book it." },
      { status: 400 }
    );
  }

  const consentAt = mode === "video" ? new Date() : null;

  let appt;
  try {
    appt = await store.addAppointment({
      doctorId,
      slotId,
      patientUserId: user.id,
      patientName: user.name,
      patientEmail: user.email,
      patientPhone,
      reason,
      mode,
      departmentId,
      consentAt,
    });
  } catch (err) {
    // The account asked to be deleted after the sign-in check: signed out now.
    if (err instanceof AccountNotActiveError) {
      return NextResponse.json(
        { error: "Please log in as a patient to book an appointment." },
        { status: 401 }
      );
    }
    throw err;
  }

  if (!appt) {
    return NextResponse.json(
      { error: "This slot is already booked." },
      { status: 409 }
    );
  }

  return NextResponse.json(appt, { status: 201 });
}

/**
 * PATCH /api/appointments {id, action, slotId?}
 *
 * A patient cancels or moves their own visit while it is still ahead; a doctor
 * cancels, completes or marks no-show on their own doctor's visits; the admin
 * does all of it. The role and the doctor link come from the verified user,
 * never from the body.
 */
export async function PATCH(req: Request) {
  const user = await getRequestUser(req);
  if (!user) {
    return NextResponse.json({ error: "Login required." }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  if (body === null || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json(
      { error: "A JSON object is required." },
      { status: 400 }
    );
  }
  const fields = body as Record<string, unknown>;

  const id = readString(fields.id);
  if (!id) {
    return NextResponse.json({ error: "id is required." }, { status: 400 });
  }

  // The action, or the admin page's status mapped to it. A status is only
  // honoured for the admin, so nobody else can confirm or complete a visit.
  let action: Action | null = isAction(fields.action) ? fields.action : null;
  if (!action && user.role === "ADMIN") {
    const status = readString(fields.status);
    if (status) action = STATUS_ACTIONS[status] ?? null;
  }
  if (!action) {
    return NextResponse.json(
      { error: "action must be cancel, reschedule, complete or no-show." },
      { status: 400 }
    );
  }

  const appointment = await store.getAppointment(id);
  if (!appointment) {
    return NextResponse.json(
      { error: "Appointment not found." },
      { status: 404 }
    );
  }

  if (!mayAct(user, appointment, action)) {
    return NextResponse.json(
      { error: "You cannot change this appointment." },
      { status: 403 }
    );
  }

  // A cancelled, completed or no-show visit is final: every action is a 409,
  // checked before any slot is touched or any time window is applied.
  if (!LIVE_STATUSES.includes(appointment.status)) {
    return NextResponse.json(
      { error: "This appointment can no longer change." },
      { status: 409 }
    );
  }

  const slot = await store.getSlot(appointment.slotId);
  if (!slot) {
    return NextResponse.json(
      { error: "The slot of this appointment no longer exists." },
      { status: 400 }
    );
  }

  if (action === "cancel") {
    if (user.role === "PATIENT" && isPast(slot.date, slot.time)) {
      return NextResponse.json(
        { error: "This visit has already started and cannot be cancelled." },
        { status: 400 }
      );
    }
    return actionResponse(await store.cancelAppointment(id));
  }

  if (action === "reschedule") {
    const slotId = readString(fields.slotId);
    if (!slotId) {
      return NextResponse.json(
        { error: "slotId is required to reschedule." },
        { status: 400 }
      );
    }
    if (user.role === "PATIENT" && isPast(slot.date, slot.time)) {
      return NextResponse.json(
        { error: "This visit has already started and cannot be moved." },
        { status: 400 }
      );
    }
    const target = await store.getSlot(slotId);
    if (!target || target.closed) {
      return NextResponse.json({ error: "Slot not found." }, { status: 404 });
    }
    if (target.doctorId !== appointment.doctorId) {
      return NextResponse.json(
        { error: "The new slot belongs to another doctor." },
        { status: 400 }
      );
    }
    if (isPast(target.date, target.time)) {
      return NextResponse.json(
        { error: "The new slot is in the past." },
        { status: 400 }
      );
    }
    return actionResponse(await store.rescheduleAppointment(id, slotId));
  }

  if (action === "complete" || action === "no-show") {
    if (
      user.role === "DOCTOR" &&
      minutesUntil(slot.date, slot.time) > DOCTOR_WINDOW_MINUTES
    ) {
      return NextResponse.json(
        {
          error:
            "A visit can be completed or marked no-show from 15 minutes before it starts.",
        },
        { status: 400 }
      );
    }
    return actionResponse(
      await store.finishAppointment(id, action === "complete" ? "completed" : "no-show")
    );
  }

  // The admin page's confirm: a pending or confirmed visit becomes confirmed.
  return actionResponse(await store.confirmAppointment(id));
}

/** Whether this verified user may run this action on this appointment. */
function mayAct(
  user: MobileUser,
  appointment: { patientUserId?: string | null; doctorId: string },
  action: Action
): boolean {
  if (user.role === "ADMIN") return true;
  if (user.role === "DOCTOR") {
    if (!user.doctorId || user.doctorId !== appointment.doctorId) return false;
    return action === "cancel" || action === "complete" || action === "no-show";
  }
  if (user.role === "PATIENT") {
    if (!appointment.patientUserId || appointment.patientUserId !== user.id) {
      return false;
    }
    return action === "cancel" || action === "reschedule";
  }
  return false;
}
