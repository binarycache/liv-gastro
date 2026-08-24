import { NextResponse } from "next/server";
import { store } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(store.getSubscriptions());
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const { planId, planName, patientName, patientEmail, patientPhone, price } =
    body;

  if (!planId || !planName || !patientName || !patientEmail) {
    return NextResponse.json(
      { error: "planId, planName, patientName and patientEmail are required." },
      { status: 400 }
    );
  }

  const sub = store.addSubscription({
    planId,
    planName,
    patientName,
    patientEmail,
    patientPhone: patientPhone ?? "",
    price: Number(price) || 0,
  });

  return NextResponse.json(sub, { status: 201 });
}
