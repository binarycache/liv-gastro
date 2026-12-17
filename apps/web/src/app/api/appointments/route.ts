import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { store } from "@/lib/store";
import { getRequestUser } from "@/lib/mobile-auth";
import { isPast } from "@/lib/slot-time";

export const dynamic = "force-dynamic";

/** A booking is either a visit at the clinic or a video consult. */
const MODES = ["clinic", "video"];

export async function GET(req: Request) {
  const user = await getRequestUser(req);
  if (!user) {
    return NextResponse.json({ error: "Login required." }, { status: 401 });
  }
  if (user.role === "ADMIN") {
    return NextResponse.json(await store.getAppointments());
  }
  if (user.role === "DOCTOR" && user.doctorId) {
    return NextResponse.json(await store.getAppointments(user.doctorId));
  }
  if (user.role === "PATIENT") {
    return NextResponse.json(await store.getPatientAppointments(user.id));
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
  const { doctorId, slotId, patientPhone, reason } = body ?? {};

  // The section is optional: the website books without one.
  const departmentId =
    typeof body?.departmentId === "string" && body.departmentId
      ? body.departmentId
      : null;
  // A booking without a mode is a clinic visit, as the website sends today.
  const mode = body?.mode === undefined || body?.mode === null ? "clinic" : body.mode;
  const consent = body?.consent === true;

  if (!doctorId || !slotId) {
    return NextResponse.json(
      { error: "doctorId and slotId are required." },
      { status: 400 }
    );
  }

  if (typeof mode !== "string" || !MODES.includes(mode)) {
    return NextResponse.json(
      { error: "mode must be clinic or video." },
      { status: 400 }
    );
  }

  const slot = await store.getSlot(slotId);
  if (!slot) {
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

  const appt = await store.addAppointment({
    doctorId,
    slotId,
    patientUserId: user.id,
    patientName: user.name,
    patientEmail: user.email,
    patientPhone: patientPhone ?? "",
    reason: reason ?? "",
    mode,
    departmentId,
    consentAt,
  });

  if (!appt) {
    return NextResponse.json(
      { error: "This slot is already booked." },
      { status: 409 }
    );
  }

  return NextResponse.json(appt, { status: 201 });
}

export async function PATCH(req: Request) {
  const user = await getRequestUser(req);
  if (!user || user.role !== "ADMIN") {
    return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const { id, status } = body;
  if (!id || !status) {
    return NextResponse.json(
      { error: "id and status are required." },
      { status: 400 }
    );
  }

  const updated = await store.updateAppointmentStatus(id, status);
  if (!updated) {
    return NextResponse.json({ error: "Appointment not found." }, { status: 404 });
  }
  return NextResponse.json(updated);
}
