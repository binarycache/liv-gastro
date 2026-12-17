import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { store } from "@/lib/store";
import { getRazorpayClient, publicRazorpayKey } from "@/lib/razorpay";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

/** Create a Razorpay order for an appointment fee (INR paise). */
export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Login required." }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const appointmentId = body.appointmentId as string | undefined;
  if (!appointmentId) {
    return NextResponse.json(
      { error: "appointmentId is required." },
      { status: 400 }
    );
  }

  const appt = await store.getAppointment(appointmentId);
  if (!appt) {
    return NextResponse.json({ error: "Appointment not found." }, { status: 404 });
  }
  if (appt.patientUserId && appt.patientUserId !== session.user.id) {
    return NextResponse.json({ error: "Not your appointment." }, { status: 403 });
  }
  if (appt.paymentStatus === "paid") {
    return NextResponse.json({ error: "Already paid." }, { status: 400 });
  }

  const doctor = await store.getDoctor(appt.doctorId);
  if (!doctor) {
    return NextResponse.json({ error: "Doctor not found." }, { status: 404 });
  }

  const amountPaise = doctor.fee * 100;
  try {
    const razorpay = getRazorpayClient();
    const order = await razorpay.orders.create({
      amount: amountPaise,
      currency: "INR",
      receipt: `appt_${appointmentId}`.slice(0, 40),
      notes: {
        appointmentId,
        doctorId: doctor.id,
        patientUserId: session.user.id,
      },
    });

    await prisma.appointment.update({
      where: { id: appointmentId },
      data: {
        paymentStatus: "created",
        amountPaise,
        razorpayOrderId: order.id,
      },
    });

    return NextResponse.json({
      orderId: order.id,
      amount: amountPaise,
      currency: "INR",
      key: publicRazorpayKey(),
      appointmentId,
      doctorName: doctor.name,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Could not create Razorpay order.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
