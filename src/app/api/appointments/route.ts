import { NextResponse } from "next/server";
import { store } from "@/lib/store";
import type { AppointmentStatus } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(store.getAppointments());
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const { doctorId, slotId, patientName, patientEmail, patientPhone, reason } =
    body;

  if (!doctorId || !slotId || !patientName || !patientEmail) {
    return NextResponse.json(
      { error: "doctorId, slotId, patientName and patientEmail are required." },
      { status: 400 }
    );
  }

  const slot = store.getSlot(slotId);
  if (!slot) {
    return NextResponse.json({ error: "Slot not found." }, { status: 404 });
  }
  if (slot.booked) {
    return NextResponse.json(
      { error: "This slot is already booked." },
      { status: 409 }
    );
  }

  const appt = store.addAppointment({
    doctorId,
    slotId,
    patientName,
    patientEmail,
    patientPhone: patientPhone ?? "",
    reason: reason ?? "",
  });

  return NextResponse.json(appt, { status: 201 });
}

export async function PATCH(req: Request) {
  const body = await req.json().catch(() => ({}));
  const { id, status } = body;
  if (!id || !status) {
    return NextResponse.json(
      { error: "id and status are required." },
      { status: 400 }
    );
  }
  const valid: AppointmentStatus[] = ["pending", "confirmed", "cancelled"];
  if (!valid.includes(status)) {
    return NextResponse.json({ error: "Invalid status." }, { status: 400 });
  }
  const appt = store.updateAppointmentStatus(id, status);
  if (!appt) {
    return NextResponse.json(
      { error: "Appointment not found." },
      { status: 404 }
    );
  }
  return NextResponse.json(appt);
}
