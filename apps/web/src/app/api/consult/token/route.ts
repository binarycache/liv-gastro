import { NextResponse } from "next/server";
import { AccessToken, TrackSource } from "livekit-server-sdk";
import { prisma } from "@/lib/prisma";
import { getRequestUser } from "@/lib/mobile-auth";
import {
  VIDEO_MAX_TOKEN_SECONDS,
  readVideoSettings,
  videoRoomName,
  videoWindow,
} from "@/lib/video-consult";

export const dynamic = "force-dynamic";

/** The statuses a video room is still open for; anything else is final. */
const LIVE_STATUSES = ["pending", "confirmed"];

/** Said when the human has not added the LiveKit settings yet. */
const NOT_CONFIGURED = {
  code: "VIDEO_NOT_CONFIGURED",
  error: "Video consults are not set up yet.",
};

/** The appointmentId of a JSON body, or "" when it is not a non-empty string. */
function readAppointmentId(body: unknown): string {
  if (body === null || typeof body !== "object" || Array.isArray(body)) return "";
  const value = (body as Record<string, unknown>).appointmentId;
  return typeof value === "string" ? value : "";
}

/**
 * POST /api/consult/token {appointmentId}
 *
 * A short-lived LiveKit pass into one private room, for the visit's own
 * patient or its doctor and nobody else. The admin is refused too: a consult
 * is between the two people in it. The role and the doctor link come from the
 * verified user, never from the body.
 */
export async function POST(req: Request) {
  const user = await getRequestUser(req);
  if (!user) {
    return NextResponse.json({ error: "Login required." }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const appointmentId = readAppointmentId(body);
  if (!appointmentId) {
    return NextResponse.json(
      { error: "appointmentId is required." },
      { status: 400 }
    );
  }

  const appointment = await prisma.appointment.findUnique({
    where: { id: appointmentId },
    include: { doctor: { select: { name: true } } },
  });
  if (!appointment) {
    return NextResponse.json(
      { error: "Appointment not found." },
      { status: 404 }
    );
  }

  // The two people in the visit, and nobody else. A stranger learns nothing
  // past this point: not the mode, not the status, not when the room opens.
  const doctorId = user.role === "DOCTOR" ? user.doctorId ?? null : null;
  const isPatient =
    user.role !== "ADMIN" &&
    Boolean(appointment.patientUserId) &&
    appointment.patientUserId === user.id;
  const isDoctor =
    user.role === "DOCTOR" &&
    Boolean(doctorId) &&
    doctorId === appointment.doctorId;
  if (!isPatient && !isDoctor) {
    return NextResponse.json(
      { error: "You cannot join this consult." },
      { status: 403 }
    );
  }

  if (appointment.mode !== "video") {
    return NextResponse.json(
      { code: "NOT_VIDEO", error: "This appointment is not a video consult." },
      { status: 409 }
    );
  }
  if (!LIVE_STATUSES.includes(appointment.status)) {
    return NextResponse.json(
      { code: "NOT_ACTIVE", error: "This appointment is no longer active." },
      { status: 409 }
    );
  }

  const slot = await prisma.scheduleSlot.findUnique({
    where: { id: appointment.slotId },
  });
  if (!slot) {
    return NextResponse.json(
      { error: "The slot of this appointment no longer exists." },
      { status: 404 }
    );
  }

  const { opensAt, endsAt } = videoWindow(slot.date, slot.time);
  const now = Date.now();
  if (now < opensAt.getTime()) {
    return NextResponse.json(
      { code: "TOO_EARLY", opensAt: opensAt.toISOString() },
      { status: 409 }
    );
  }
  if (now > endsAt.getTime()) {
    return NextResponse.json(
      { code: "ENDED", error: "This consult has ended." },
      { status: 409 }
    );
  }

  // Checked after the access rules, so a stranger never learns more than 403.
  const settings = readVideoSettings();
  if (!settings) {
    return NextResponse.json(NOT_CONFIGURED, { status: 503 });
  }

  const roomName = videoRoomName(appointment.id);
  const identity = isPatient ? "patient-" + user.id : "doctor-" + doctorId;
  const displayName = isPatient
    ? user.name || appointment.patientName
    : user.name || appointment.doctor?.name || "Doctor";

  // The pass ends with the window, and never lasts more than two hours.
  const seconds = Math.min(
    Math.max(
      Math.floor(endsAt.getTime() / 1000) - Math.floor(now / 1000),
      1
    ),
    VIDEO_MAX_TOKEN_SECONDS
  );

  const accessToken = new AccessToken(settings.apiKey, settings.apiSecret, {
    identity,
    name: displayName,
    ttl: seconds + "s",
  });
  accessToken.addGrant({
    room: roomName,
    roomJoin: true,
    canPublish: true,
    canPublishData: false,
    canPublishSources: [TrackSource.CAMERA, TrackSource.MICROPHONE],
    canSubscribe: true,
  });

  let token: string;
  try {
    token = await accessToken.toJwt();
  } catch {
    // The SDK's own error can name the key or the secret, so it is dropped.
    return NextResponse.json(
      { error: "The video pass could not be created." },
      { status: 500 }
    );
  }

  return NextResponse.json({
    url: settings.url,
    token,
    roomName,
    identity,
    expiresAt: endsAt.toISOString(),
  });
}
