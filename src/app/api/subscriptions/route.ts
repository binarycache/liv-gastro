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
  return NextResponse.json(await store.getSubscriptions());
}

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session || session.user.role !== "PATIENT") {
    return NextResponse.json(
      { error: "Please log in as a patient to subscribe." },
      { status: 401 }
    );
  }

  const body = await req.json().catch(() => ({}));
  const { planId, planName, price, patientPhone } = body;

  if (!planId || !planName) {
    return NextResponse.json(
      { error: "planId and planName are required." },
      { status: 400 }
    );
  }

  const sub = await store.addSubscription({
    planId,
    planName,
    patientUserId: session.user.id,
    patientName: session.user.name ?? "",
    patientEmail: session.user.email ?? "",
    patientPhone: patientPhone ?? "",
    price: Number(price) || 0,
  });

  return NextResponse.json(sub, { status: 201 });
}
