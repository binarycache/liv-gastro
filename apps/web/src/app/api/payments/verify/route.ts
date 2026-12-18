import { NextResponse } from "next/server";
import { createHmac, timingSafeEqual } from "crypto";
import { getRequestUser } from "@/lib/mobile-auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

/** The statuses a visit can still be paid for; anything else is final. */
const LIVE_STATUSES = ["pending", "confirmed"];

export async function POST(req: Request) {
  const user = await getRequestUser(req);
  if (!user) {
    return NextResponse.json({ error: "Login required." }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const {
    razorpay_order_id,
    razorpay_payment_id,
    razorpay_signature,
    appointmentId,
  } = (body ?? {}) as Record<string, unknown>;

  // Every field is checked for type before it is used.
  if (
    typeof razorpay_order_id !== "string" ||
    !razorpay_order_id ||
    typeof razorpay_payment_id !== "string" ||
    !razorpay_payment_id ||
    typeof razorpay_signature !== "string" ||
    !razorpay_signature ||
    typeof appointmentId !== "string" ||
    !appointmentId
  ) {
    return NextResponse.json({ error: "Missing payment fields." }, { status: 400 });
  }

  const secret = process.env.RAZORPAY_KEY_SECRET;
  if (!secret) {
    return NextResponse.json(
      { error: "Razorpay secret not configured." },
      { status: 500 }
    );
  }

  const expected = createHmac("sha256", secret)
    .update(`${razorpay_order_id}|${razorpay_payment_id}`)
    .digest("hex");

  const given = Buffer.from(razorpay_signature, "utf8");
  const wanted = Buffer.from(expected, "utf8");
  if (given.length !== wanted.length || !timingSafeEqual(given, wanted)) {
    return NextResponse.json({ error: "Invalid payment signature." }, { status: 400 });
  }

  const appt = await prisma.appointment.findUnique({ where: { id: appointmentId } });
  if (!appt) {
    return NextResponse.json({ error: "Appointment not found." }, { status: 404 });
  }
  // Only the visit's own patient may confirm it, and only for the order
  // that was made for this visit: a validly signed pair from another visit
  // proves nothing here.
  if (!appt.patientUserId || appt.patientUserId !== user.id) {
    return NextResponse.json(
      { error: "You cannot pay for this appointment." },
      { status: 403 }
    );
  }
  if (!appt.razorpayOrderId || appt.razorpayOrderId !== razorpay_order_id) {
    return NextResponse.json({ error: "Order mismatch." }, { status: 400 });
  }

  // The same verified payment arriving again (the app retries) is a success.
  if (
    appt.paymentStatus === "paid" &&
    appt.razorpayPaymentId === razorpay_payment_id &&
    LIVE_STATUSES.includes(appt.status)
  ) {
    return NextResponse.json({
      success: true,
      appointmentId,
      status: appt.status,
      paymentStatus: "paid",
    });
  }

  // A payment confirms a visit only while it is still open (pending, or
  // confirmed by the clinic and unpaid): the status is part of the conditional
  // update, so a cancel that lands first wins and the visit never comes back. The payment itself is always recorded, so a late
  // payment for a cancelled visit can still be refunded.
  const confirmed = await prisma.appointment.updateMany({
    where: {
      id: appointmentId,
      razorpayOrderId: razorpay_order_id,
      status: { in: LIVE_STATUSES },
    },
    data: {
      status: "confirmed",
      paymentStatus: "paid",
      razorpayPaymentId: razorpay_payment_id,
      razorpayOrderId: razorpay_order_id,
    },
  });

  if (confirmed.count === 0) {
    await prisma.appointment.updateMany({
      where: { id: appointmentId, razorpayOrderId: razorpay_order_id },
      data: {
        paymentStatus: "paid",
        razorpayPaymentId: razorpay_payment_id,
        razorpayOrderId: razorpay_order_id,
      },
    });
    return NextResponse.json(
      {
        error:
          "This appointment is no longer open, so the payment was recorded but the visit was not confirmed.",
      },
      { status: 409 }
    );
  }

  return NextResponse.json({
    success: true,
    appointmentId,
    status: "confirmed",
    paymentStatus: "paid",
  });
}
