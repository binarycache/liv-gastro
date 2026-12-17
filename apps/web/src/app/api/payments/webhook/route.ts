import { NextResponse } from "next/server";
import { createHmac } from "crypto";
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
  if (expected !== signature) {
    return NextResponse.json({ error: "Invalid signature." }, { status: 400 });
  }

  const event = JSON.parse(raw) as {
    event?: string;
    payload?: { payment?: { entity?: { order_id?: string; id?: string } } };
  };

  if (event.event === "payment.captured") {
    const orderId = event.payload?.payment?.entity?.order_id;
    const paymentId = event.payload?.payment?.entity?.id;
    if (orderId) {
      await prisma.appointment.updateMany({
        where: { razorpayOrderId: orderId },
        data: {
          paymentStatus: "paid",
          razorpayPaymentId: paymentId,
          status: "confirmed",
        },
      });
      await prisma.subscription.updateMany({
        where: { razorpayOrderId: orderId },
        data: {
          paymentStatus: "paid",
          razorpayPaymentId: paymentId,
          status: "active",
        },
      });
    }
  }

  if (event.event === "payment.failed") {
    const orderId = event.payload?.payment?.entity?.order_id;
    if (orderId) {
      await prisma.appointment.updateMany({
        where: { razorpayOrderId: orderId },
        data: { paymentStatus: "failed" },
      });
    }
  }

  return NextResponse.json({ ok: true });
}
