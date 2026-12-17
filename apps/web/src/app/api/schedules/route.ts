import { NextResponse } from "next/server";
import { store } from "@/lib/store";
import { getRequestUser } from "@/lib/mobile-auth";
import { canManageDoctor } from "@/lib/roles";
import { isPast, isValidSlotDate, isValidSlotTime } from "@/lib/slot-time";

export const dynamic = "force-dynamic";

type SlotInput = { doctorId: string; date: string; time: string };

/** A slot body item, or null when any field is missing or of the wrong type. */
function readSlot(value: unknown): SlotInput | null {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  const { doctorId, date, time } = value as Record<string, unknown>;
  if (typeof doctorId !== "string" || !doctorId) return null;
  if (!isValidSlotDate(date) || !isValidSlotTime(time)) return null;
  return { doctorId, date, time };
}

/** Why a slot cannot be created, or null when it can. */
function slotProblem(slot: SlotInput): string | null {
  if (isPast(slot.date, slot.time)) {
    return "A slot cannot be created in the past.";
  }
  return null;
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const doctorId = searchParams.get("doctorId") ?? undefined;
  const availableOnly = searchParams.get("available") === "1";

  let slots = await store.getSlots(doctorId);
  if (availableOnly) {
    slots = slots.filter((s) => !s.booked && !isPast(s.date, s.time));
  }
  // Earliest first, so the app can show the next free times in order.
  slots = [...slots].sort((a, b) =>
    a.date === b.date
      ? a.time < b.time
        ? -1
        : a.time > b.time
          ? 1
          : 0
      : a.date < b.date
        ? -1
        : 1
  );
  return NextResponse.json(slots);
}

export async function POST(req: Request) {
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

  const role = user.role;
  const userDoctorId = user.doctorId;

  if (Array.isArray((body as Record<string, unknown>).items)) {
    const items = (body as Record<string, unknown>).items as unknown[];
    const permitted: SlotInput[] = [];
    for (const item of items) {
      const slot = readSlot(item);
      if (!slot) continue;
      if (!canManageDoctor(role, userDoctorId, slot.doctorId)) continue;
      permitted.push(slot);
    }
    if (permitted.length === 0) {
      return NextResponse.json(
        { error: "No slots you are allowed to create." },
        { status: 403 }
      );
    }
    const allowed = permitted.filter((slot) => !slotProblem(slot));
    if (allowed.length === 0) {
      return NextResponse.json(
        { error: "A slot cannot be created in the past." },
        { status: 400 }
      );
    }
    const count = await store.addSlotsBulk(allowed);
    return NextResponse.json({ created: count }, { status: 201 });
  }

  const slot = readSlot(body);
  if (!slot) {
    return NextResponse.json(
      { error: "doctorId, date and time are required, as YYYY-MM-DD and HH:mm." },
      { status: 400 }
    );
  }

  if (!canManageDoctor(role, userDoctorId, slot.doctorId)) {
    return NextResponse.json(
      { error: "You can only manage your own schedule." },
      { status: 403 }
    );
  }

  const problem = slotProblem(slot);
  if (problem) {
    return NextResponse.json({ error: problem }, { status: 400 });
  }

  const created = await store.addSlot(slot);
  return NextResponse.json(created, { status: 201 });
}

export async function DELETE(req: Request) {
  const user = await getRequestUser(req);
  if (!user) {
    return NextResponse.json({ error: "Login required." }, { status: 401 });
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
  if (!canManageDoctor(user.role, user.doctorId, slot.doctorId)) {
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
  // A cancelled visit still names its slot, so the row cannot be deleted
  // without losing that record. Say so instead of failing on the foreign key.
  if (await store.slotHasAppointments(id)) {
    return NextResponse.json(
      {
        error:
          "This slot is kept by a cancelled appointment and cannot be deleted.",
      },
      { status: 400 }
    );
  }

  const ok = await store.deleteSlot(id);
  if (ok === "referenced") {
    return NextResponse.json(
      {
        error:
          "This slot is kept by a cancelled appointment and cannot be deleted.",
      },
      { status: 400 }
    );
  }
  if (ok === "missing") {
    return NextResponse.json({ error: "Slot not found." }, { status: 404 });
  }
  return NextResponse.json({ success: true });
}
