import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { store } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session || session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  }
  return NextResponse.json(await store.getAppointments());
}

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session || session.user.role !== "PATIENT") {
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
    patientUserId: session.user.id,
    patientName: session.user.name ?? "",
    patientEmail: session.user.email ?? "",
    patientPhone: patientPhone ?? "",
    reason: reason ?? "",
  });

  return NextResponse.json(appt, { status: 201 });
}

export async function PATCH(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session || session.user.role !== "ADMIN") {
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
  const valid = ["pending", "confirmed", "cancelled"];
  if (!valid.includes(status)) {
    return NextResponse.json({ error: "Invalid status." }, { status: 400 });
  }
  const appt = await store.updateAppointmentStatus(id, status);
  if (!appt) {
    return NextResponse.json(
      { error: "Appointment not found." },
      { status: 404 }
    );
  }
  return NextResponse.json(appt);
}
