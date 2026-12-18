import { NextResponse } from "next/server";
import { AccountNotActiveError, store } from "@/lib/store";
import { getRequestUser } from "@/lib/mobile-auth";
import { PHONE_ERROR, normalizePhone } from "@/lib/contact";

export const dynamic = "force-dynamic";

/** Admin list of every subscription (web session or mobile token). */
export async function GET(req: Request) {
  const user = await getRequestUser(req);
  if (!user || user.role !== "ADMIN") {
    return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  }
  return NextResponse.json(await store.getSubscriptions());
}

/**
 * Request a plan. The request is recorded as pending and unpaid, at the name
 * and price held in the Plan table; only payment or the clinic admin can make
 * it active.
 */
export async function POST(req: Request) {
  const user = await getRequestUser(req);
  if (!user || user.role !== "PATIENT") {
    return NextResponse.json(
      { error: "Please log in as a patient to subscribe." },
      { status: 401 }
    );
  }

  const body = await req.json().catch(() => ({}));
  const planId = typeof body?.planId === "string" ? body.planId : "";
  const patientPhone = normalizePhone(body?.patientPhone);

  if (!planId) {
    return NextResponse.json({ error: "planId is required." }, { status: 400 });
  }
  if (patientPhone === null) {
    return NextResponse.json({ error: PHONE_ERROR }, { status: 400 });
  }

  const plan = await store.getPlan(planId);
  if (!plan) {
    return NextResponse.json({ error: "Plan not found." }, { status: 404 });
  }

  const existing = await store.getOpenSubscription(user.id, plan.id);
  if (existing) {
    return NextResponse.json(
      { error: "You already have a pending or active subscription for this plan." },
      { status: 409 }
    );
  }

  let sub;
  try {
    sub = await store.addSubscription({
      planId: plan.id,
      planName: plan.name,
      patientUserId: user.id,
      patientName: user.name,
      patientEmail: user.email,
      patientPhone,
      price: plan.price,
      amountPaise: plan.price * 100,
      status: "pending",
      paymentStatus: "unpaid",
    });
  } catch (err) {
    // The account asked to be deleted after the sign-in check: signed out now.
    if (err instanceof AccountNotActiveError) {
      return NextResponse.json(
        { error: "Please log in as a patient to subscribe." },
        { status: 401 }
      );
    }
    throw err;
  }

  return NextResponse.json(sub, { status: 201 });
}
