import { NextResponse } from "next/server";
import { store } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const doctorId = searchParams.get("doctorId") ?? undefined;
  return NextResponse.json(store.getSlots(doctorId));
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const { items, doctorId, date, time } = body;

  // Bulk create
  if (Array.isArray(items)) {
    const valid = items.filter(
      (i: { doctorId: string; date: string; time: string }) =>
        i.doctorId && i.date && i.time
    );
    const created = store.addSlotsBulk(valid);
    return NextResponse.json({ created: created.length }, { status: 201 });
  }

  if (!doctorId || !date || !time) {
    return NextResponse.json(
      { error: "doctorId, date and time are required." },
      { status: 400 }
    );
  }

  const slot = store.addSlot({ doctorId, date, time });
  return NextResponse.json(slot, { status: 201 });
}

export async function DELETE(req: Request) {
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "id is required." }, { status: 400 });
  }
  const ok = store.deleteSlot(id);
  if (!ok) {
    return NextResponse.json({ error: "Slot not found." }, { status: 404 });
  }
  return NextResponse.json({ success: true });
}
