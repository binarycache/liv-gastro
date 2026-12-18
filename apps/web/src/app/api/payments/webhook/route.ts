import { NextResponse } from "next/server";
import { createHmac, timingSafeEqual } from "crypto";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

/** Razorpay webhook source of truth for payment.captured. */
export async function POST(req: Request) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) {
    return NextResponse.json(
      { error: "Webhook secret not configured." },
      { status: 500 }
    );
  }

  const raw = await req.text();
  const signature = req.headers.get("x-razorpay-signature") ?? "";
  const expected = createHmac("sha256", secret).update(raw).digest("hex");
  const given = Buffer.from(signature, "utf8");
  const wanted = Buffer.from(expected, "utf8");
  if (given.length !== wanted.length || !timingSafeEqual(given, wanted)) {
    return NextResponse.json({ error: "Invalid signature." }, { status: 400 });
  }

  const event = JSON.parse(raw) as {
    event?: string;
    payload?: { payment?: { entity?: { order_id?: unknown; id?: unknown } } };
  };

  if (event.event === "payment.captured") {
    const rawOrderId = event.payload?.payment?.entity?.order_id;
    const rawPaymentId = event.payload?.payment?.entity?.id;
    const orderId = typeof rawOrderId === "string" && rawOrderId ? rawOrderId : null;
    const paymentId =
      typeof rawPaymentId === "string" && rawPaymentId ? rawPaymentId : null;
    if (orderId) {
      // Confirm only a visit that is still pending: the status is part of the
      // conditional update, so a cancelled, completed or no-show visit keeps
      // its status and never comes back to life.
      await prisma.appointment.updateMany({
        where: { razorpayOrderId: orderId, status: "pending" },
        data: {
          status: "confirmed",
          paymentStatus: "paid",
          ...(paymentId ? { razorpayPaymentId: paymentId } : {}),
        },
      });
      // The payment is recorded for every visit of this order, so a late one
      // for a cancelled visit can still be refunded.
      await prisma.appointment.updateMany({
        where: { razorpayOrderId: orderId },
        data: {
          paymentStatus: "paid",
          ...(paymentId ? { razorpayPaymentId: paymentId } : {}),
        },
      });
      await prisma.subscription.updateMany({
        where: { razorpayOrderId: orderId, status: "pending" },
        data: {
          paymentStatus: "paid",
          ...(paymentId ? { razorpayPaymentId: paymentId } : {}),
          status: "active",
        },
      });
    }
  }

  if (event.event === "payment.failed") {
    const rawOrderId = event.payload?.payment?.entity?.order_id;
    const orderId = typeof rawOrderId === "string" && rawOrderId ? rawOrderId : null;
    if (orderId) {
      await prisma.appointment.updateMany({
        where: { razorpayOrderId: orderId },
        data: { paymentStatus: "failed" },
      });
    }
  }

  return NextResponse.json({ ok: true });
}
