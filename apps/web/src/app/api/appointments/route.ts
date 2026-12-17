import { NextResponse } from "next/server";
import { store } from "@/lib/store";
import { getRequestUser } from "@/lib/mobile-auth";

export const dynamic = "force-dynamic";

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
  const { doctorId, slotId, patientPhone, reason } = body;

  if (!doctorId || !slotId) {
    return NextResponse.json(
      { error: "doctorId and slotId are required." },
      { status: 400 }
    );
  }

  const slot = await store.getSlot(slotId);
  if (!slot) {
    return NextResponse.json({ error: "Slot not found." }, { status: 404 });
  }
  if (slot.booked) {
    return NextResponse.json(
      { error: "This slot is already booked." },
      { status: 409 }
    );
  }

  const appt = await store.addAppointment({
    doctorId,
    slotId,
    patientUserId: user.id,
    patientName: user.name,
    patientEmail: user.email,
    patientPhone: patientPhone ?? "",
    reason: reason ?? "",
  });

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
