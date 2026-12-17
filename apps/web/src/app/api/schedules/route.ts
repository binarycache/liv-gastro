import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { store } from "@/lib/store";
import { canManageDoctor, isStaff } from "@/lib/roles";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const doctorId = searchParams.get("doctorId") ?? undefined;
  const availableOnly = searchParams.get("available") === "1";

  let slots = await store.getSlots(doctorId);
  if (availableOnly) {
    slots = slots.filter((s) => !s.booked);
  }
  return NextResponse.json(slots);
}

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session || !isStaff(session.user.role)) {
    return NextResponse.json({ error: "Staff access required." }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const { items, doctorId, date, time } = body;
  const role = session.user.role;
  const userDoctorId = session.user.doctorId;

  if (Array.isArray(items)) {
    const valid = items.filter(
      (i: { doctorId: string; date: string; time: string }) =>
        i.doctorId &&
        i.date &&
        i.time &&
        canManageDoctor(role, userDoctorId, i.doctorId)
    );
    if (valid.length === 0) {
      return NextResponse.json(
        { error: "No slots you are allowed to create." },
        { status: 403 }
      );
    }
    const count = await store.addSlotsBulk(valid);
    return NextResponse.json({ created: count }, { status: 201 });
  }

  if (!doctorId || !date || !time) {
    return NextResponse.json(
      { error: "doctorId, date and time are required." },
      { status: 400 }
    );
  }

  if (!canManageDoctor(role, userDoctorId, doctorId)) {
    return NextResponse.json(
      { error: "You can only manage your own schedule." },
      { status: 403 }
    );
  }

  const slot = await store.addSlot({ doctorId, date, time });
  return NextResponse.json(slot, { status: 201 });
}

export async function DELETE(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session || !isStaff(session.user.role)) {
    return NextResponse.json({ error: "Staff access required." }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "id is required." }, { status: 400 });
  }

  const slot = await store.getSlot(id);
  if (!slot) {
    return NextResponse.json({ error: "Slot not found." }, { status: 404 });
  }
  if (!canManageDoctor(session.user.role, session.user.doctorId, slot.doctorId)) {
    return NextResponse.json(
      { error: "You can only manage your own schedule." },
      { status: 403 }
    );
  }
  if (slot.booked) {
    return NextResponse.json(
      { error: "Cannot delete a booked slot. Cancel the appointment first." },
      { status: 400 }
    );
  }

  const ok = await store.deleteSlot(id);
  if (!ok) {
    return NextResponse.json({ error: "Slot not found." }, { status: 404 });
  }
  return NextResponse.json({ success: true });
}
