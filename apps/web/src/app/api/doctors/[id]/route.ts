import { NextResponse } from "next/server";
import { getRequestUser } from "@/lib/mobile-auth";
import { store } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  { params }: { params: { id: string } }
) {
  const doctor = await store.getDoctor(params.id);
  if (!doctor) {
    return NextResponse.json({ error: "Doctor not found." }, { status: 404 });
  }
  return NextResponse.json(doctor);
}

export async function PUT(
  req: Request,
  { params }: { params: { id: string } }
) {
  const user = await getRequestUser();
  if (!user || user.role !== "ADMIN") {
    return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const doctor = await store.updateDoctor(params.id, body);
  if (!doctor) {
    return NextResponse.json({ error: "Doctor not found." }, { status:404 });
  }
  return NextResponse.json(doctor);
}

export async function DELETE(
  _req: Request,
  { params }: { params: { id: string } }
) {
  const user = await getRequestUser();
  if (!user || user.role !== "ADMIN") {
    return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  }

  const ok = await store.deleteDoctor(params.id);
  if (!ok) {
    return NextResponse.json({ error: "Doctor not found." }, { status: 404 });
  }
  return NextResponse.json({ success: true });
}
