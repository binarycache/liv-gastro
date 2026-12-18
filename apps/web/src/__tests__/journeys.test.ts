import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as registerPOST } from "@/app/api/auth/register/route";
import { POST as mobileLoginPOST } from "@/app/api/auth/mobile/route";
import { POST as passwordPOST } from "@/app/api/auth/password/route";
import { GET as meGET } from "@/app/api/me/route";
import { GET as departmentsGET } from "@/app/api/departments/route";
import {
  GET as schedulesGET,
  POST as schedulesPOST,
  DELETE as schedulesDELETE,
} from "@/app/api/schedules/route";
import {
  GET as appointmentsGET,
  POST as appointmentsPOST,
  PATCH as appointmentsPATCH,
} from "@/app/api/appointments/route";
import { POST as consultTokenPOST } from "@/app/api/consult/token/route";
import {
  POST as subscriptionsPOST,
  GET as subscriptionsGET,
} from "@/app/api/subscriptions/route";
import { GET as mySubscriptionsGET } from "@/app/api/subscriptions/me/route";
import { POST as createOrderPOST } from "@/app/api/payments/create-order/route";
import { POST as verifyPOST } from "@/app/api/payments/verify/route";
import { POST as webhookPOST } from "@/app/api/payments/webhook/route";
import type { MobileUser } from "@/lib/mobile-auth";
import { db, resetFakeDb, type Row } from "./fake-db";
import { makeRequest, mockServerSession, type TestRequestOptions } from "./helpers";

// Verify row s4.c1: journeys across the API the app and the website share,
// from the task criteria T1 to T5 and the subtasks s1 to s3, plus red tests for
// the advisories that the API can reach (SEC2, SEC8). Every route is the real
// handler, run in process against the in-memory fake of the Prisma client;
// bcryptjs and livekit-server-sdk are the real libraries.
vi.mock("@/lib/prisma", () => import("./fake-db"));

type Handler = (req: Request) => Promise<Response>;
type Result = { status: number; body: any; text: string };

/** Call a handler the way Next.js serves it: a thrown error becomes a 500. */
async function call(handler: unknown, req: Request): Promise<Result> {
  let res: Response;
  try {
    res = await (handler as Handler)(req);
  } catch (err) {
    const thrown = err instanceof Error ? err.message : String(err);
    return { status: 500, body: { thrown }, text: thrown };
  }
  const text = await res.text();
  try {
    return { status: res.status, body: JSON.parse(text), text };
  } catch {
    return { status: res.status, body: text, text };
  }
}

const anError = { error: expect.stringMatching(/\S/) };

// ---------------------------------------------------------------- settings

// Test-only values for the in-memory run; no real service uses them.
const LIVEKIT_URL = "wss://journeys-test.livekit.example";
const LIVEKIT_API_KEY = "APIjourneysKey1";
const LIVEKIT_API_SECRET = "journeys-livekit-secret-0123456789abcdef0123456789abcdef";
const RAZORPAY_KEY_SECRET = "journeys-razorpay-secret";
const RAZORPAY_WEBHOOK_SECRET = "journeys-webhook-secret";

function configureVideo() {
  vi.stubEnv("LIVEKIT_URL", LIVEKIT_URL);
  vi.stubEnv("LIVEKIT_API_KEY", LIVEKIT_API_KEY);
  vi.stubEnv("LIVEKIT_API_SECRET", LIVEKIT_API_SECRET);
}

function unconfigureVideo() {
  for (const name of ["LIVEKIT_URL", "LIVEKIT_API_KEY", "LIVEKIT_API_SECRET"]) {
    vi.stubEnv(name, undefined);
  }
}

// ---------------------------------------------------------------- clinic

const SHIVAM = {
  id: "doc_shivam",
  slug: "dr-shivam-bajpai",
  name: "Dr. Shivam Bajpai",
  specialty: "Hepatologist & Interventional Gastroenterologist",
  bio: "Consultant Hepatologist and Interventional Gastroenterologist.",
  experienceYears: 6,
  qualifications: "MBBS, MD, DM (Hepatology)",
  fee: 600,
  imageColor: "#002C5D",
};
const AKANKSHA = {
  id: "doc_akanksha",
  slug: "dr-akanksha-gupta-bajpai",
  name: "Dr. Akanksha Gupta Bajpai",
  specialty: "Consulting Physician & Diabetologist",
  bio: "Consulting Physician and Diabetologist.",
  experienceYears: 9,
  qualifications: "MBBS, DNB, Fellowship in Diabetes (U.K.)",
  fee: 500,
  imageColor: "#39CABB",
};

const OTHER_PATIENT: MobileUser = {
  id: "user_other",
  email: "other@example.com",
  name: "Other Patient",
  role: "PATIENT",
  doctorId: null,
};
const THIRD_PATIENT: MobileUser = {
  id: "user_third",
  email: "third@example.com",
  name: "Third Patient",
  role: "PATIENT",
  doctorId: null,
};
const ADMIN: MobileUser = {
  id: "admin_1",
  email: "admin@example.com",
  name: "Clinic Admin",
  role: "ADMIN",
  doctorId: null,
};
const DR_SHIVAM: MobileUser = {
  id: "doctor_user_shivam",
  email: "shivam@example.com",
  name: "Dr. Shivam Bajpai",
  role: "DOCTOR",
  doctorId: SHIVAM.id,
};
const DR_AKANKSHA: MobileUser = {
  id: "doctor_user_akanksha",
  email: "akanksha@example.com",
  name: "Dr. Akanksha Gupta Bajpai",
  role: "DOCTOR",
  doctorId: AKANKSHA.id,
};

// Slot times are Lucknow clinic time (UTC+05:30). Now is Monday 10 March 2031,
// 06:00 UTC, which is 11:30 in Lucknow.
const NOW = "2031-03-10T06:00:00.000Z";
const SLOT = {
  shivam1800: { id: "slot_shivam_0311_1800", doctorId: SHIVAM.id, date: "2031-03-11", time: "18:00" },
  shivam1900: { id: "slot_shivam_0311_1900", doctorId: SHIVAM.id, date: "2031-03-11", time: "19:00" },
  shivam2000: { id: "slot_shivam_0311_2000", doctorId: SHIVAM.id, date: "2031-03-11", time: "20:00" },
  shivamPast: { id: "slot_shivam_0310_1100", doctorId: SHIVAM.id, date: "2031-03-10", time: "11:00" },
  akankshaTomorrow: { id: "slot_akanksha_0311_1800", doctorId: AKANKSHA.id, date: "2031-03-11", time: "18:00" },
};
// 19:00 in Lucknow on 2031-03-11 is 13:30 UTC; join opens 15 minutes before
// (13:15 UTC) and the room closes an hour after the start (14:30 UTC).
const S1900_OPENS = "2031-03-11T13:15:00.000Z";

const SECTIONS = [
  { id: "diabetes", name: "Diabetes Care", shortName: "Diabetes", tagline: "Diabetes care in Lucknow", conditions: ["Type 2 diabetes"], sortOrder: 0 },
  { id: "gastro-liver", name: "Gastroenterology & Hepatology", shortName: "Gastro & Liver", tagline: "Liver and gut care", conditions: ["Fatty liver"], sortOrder: 1 },
  { id: "general-physician", name: "General Medicine", shortName: "General Physician", tagline: "Everyday illness", conditions: ["Fever"], sortOrder: 2 },
];

const PLAN = {
  id: "plan_liver_care",
  name: "Liver Care Plan",
  description: "A year of liver follow-up.",
  price: 4999,
  durationMonths: 12,
  features: ["4 consults"],
  highlights: ["Fibroscan"],
};

function at(iso: string) {
  vi.setSystemTime(new Date(iso));
}

async function seedUser(user: MobileUser, phone: string | null = null) {
  await db.user.create({
    data: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      doctorId: user.doctorId ?? null,
      phone,
    },
  });
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  at(NOW);
  configureVideo();
  resetFakeDb();
  await db.doctor.create({ data: SHIVAM });
  await db.doctor.create({ data: AKANKSHA });
  for (const s of SECTIONS) await db.department.create({ data: s });
  for (const [doctorId, departmentId] of [
    [AKANKSHA.id, "diabetes"],
    [SHIVAM.id, "gastro-liver"],
    [AKANKSHA.id, "general-physician"],
  ]) {
    await db.doctorDepartment.create({ data: { doctorId, departmentId } });
  }
  for (const slot of Object.values(SLOT)) {
    await db.scheduleSlot.create({ data: { ...slot, booked: false } });
  }
  await db.plan.create({ data: PLAN });
  await seedUser(OTHER_PATIENT, "9000000002");
  await seedUser(THIRD_PATIENT, "9000000003");
  await seedUser(ADMIN);
  await seedUser(DR_SHIVAM, "9000000010");
  await seedUser(DR_AKANKSHA, "9000000011");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

// ---------------------------------------------------------------- the API

type Auth = { token: string } | { user: MobileUser } | { web: MobileUser } | null;

function authOptions(auth: Auth): TestRequestOptions {
  if (!auth) return {};
  if ("web" in auth) {
    mockServerSession({
      user: {
        id: auth.web.id,
        email: auth.web.email,
        name: auth.web.name,
        role: auth.web.role,
        doctorId: auth.web.doctorId ?? null,
      },
    });
    return {};
  }
  return auth;
}

function api(handler: unknown, path: string, method: string, auth: Auth, body?: unknown) {
  return call(handler, makeRequest(path, { method, body, ...authOptions(auth) }));
}

const register = (body: Row) => api(registerPOST, "/api/auth/register", "POST", null, body);
const login = (email: string, password: string) =>
  api(mobileLoginPOST, "/api/auth/mobile", "POST", null, { email, password });
const me = (auth: Auth) => api(meGET, "/api/me", "GET", auth);
const departments = () => call(departmentsGET, makeRequest("/api/departments"));
const freeSlots = (doctorId: string) =>
  call(schedulesGET, makeRequest("/api/schedules?doctorId=" + doctorId + "&available=1"));
const book = (auth: Auth, body: Row) => api(appointmentsPOST, "/api/appointments", "POST", auth, body);
const listAppointments = (auth: Auth) => api(appointmentsGET, "/api/appointments", "GET", auth);
const act = (auth: Auth, body: Row) => api(appointmentsPATCH, "/api/appointments", "PATCH", auth, body);
const consultToken = (auth: Auth, appointmentId: string) =>
  api(consultTokenPOST, "/api/consult/token", "POST", auth, { appointmentId });

async function slotBooked(id: string): Promise<boolean | undefined> {
  return (await db.scheduleSlot.findUnique({ where: { id } }))?.booked;
}

async function appointmentRow(id: string): Promise<Row | null> {
  return db.appointment.findUnique({ where: { id } });
}

/** The payload of a LiveKit JWT, after checking its HS256 signature. */
function livekitClaims(token: string): Row {
  const [head, body, sig] = token.split(".");
  const expected = createHmac("sha256", LIVEKIT_API_SECRET)
    .update(head + "." + body)
    .digest("base64url");
  expect(sig).toBe(expected);
  return JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
}

/** A patient who signed up through the app and signed in: the mobile token. */
async function signUp(email: string, password: string, phone: string) {
  const reg = await register({ name: "Asha Verma", email, password, phone });
  expect(reg.status, reg.text).toBe(201);
  const signedIn = await login(email, password);
  expect(signedIn.status, signedIn.text).toBe(200);
  return { id: reg.body.id as string, token: signedIn.body.token as string };
}

const VIDEO_BOOKING = {
  doctorId: SHIVAM.id,
  departmentId: "gastro-liver",
  slotId: SLOT.shivam1800.id,
  mode: "video",
  consent: true,
  patientPhone: "9876543210",
  reason: "Fatty liver follow-up",
};

// ---------------------------------------------------------------- journey 1

describe("Journey 1 (T1, T2, S1a): a new patient signs up, picks a section, books a video consult and moves it", () => {
  it("register, sign in, list sections, see free slots, book with consent, reschedule; the old slot is free again", async () => {
    const asha = await signUp("asha@example.com", "asha-pass-123", "9876543210");
    expect(asha.id).toMatch(/\S/);

    const signedIn = await login("asha@example.com", "asha-pass-123");
    expect(signedIn.body.user).toEqual({
      id: asha.id,
      email: "asha@example.com",
      name: "Asha Verma",
      role: "PATIENT",
      doctorId: null,
    });

    // T1: three sections in tab order, each with its doctor.
    const sections = await departments();
    expect(sections.status).toBe(200);
    expect(
      sections.body.map((d: Row) => [d.id, d.shortName, d.doctors.map((doc: Row) => doc.name)])
    ).toEqual([
      ["diabetes", "Diabetes", ["Dr. Akanksha Gupta Bajpai"]],
      ["gastro-liver", "Gastro & Liver", ["Dr. Shivam Bajpai"]],
      ["general-physician", "General Physician", ["Dr. Akanksha Gupta Bajpai"]],
    ]);
    expect(sections.body[1].conditions).toEqual(["Fatty liver"]);

    // Free slots of the Gastro & Liver doctor: the past one is not offered.
    const before = await freeSlots(SHIVAM.id);
    expect(before.body.map((s: Row) => s.id)).toEqual([
      SLOT.shivam1800.id,
      SLOT.shivam1900.id,
      SLOT.shivam2000.id,
    ]);

    const booked = await book({ token: asha.token }, VIDEO_BOOKING);
    expect(booked.status, booked.text).toBe(201);
    expect(booked.body).toMatchObject({
      doctorId: SHIVAM.id,
      slotId: SLOT.shivam1800.id,
      patientUserId: asha.id,
      patientName: "Asha Verma",
      patientEmail: "asha@example.com",
      patientPhone: "9876543210",
      mode: "video",
      departmentId: "gastro-liver",
      status: "pending",
    });
    const stored = await appointmentRow(booked.body.id);
    expect(stored?.consentAt).toEqual(new Date(NOW));
    expect(await slotBooked(SLOT.shivam1800.id)).toBe(true);

    // The patient's Appointments tab shows it, with when Join opens.
    const mine = await listAppointments({ token: asha.token });
    expect(mine.body.map((a: Row) => [a.id, a.mode, a.slot, a.videoOpensAt])).toEqual([
      [booked.body.id, "video", { date: "2031-03-11", time: "18:00" }, "2031-03-11T12:15:00.000Z"],
    ]);

    // Reschedule to 19:00: the visit moves, the 18:00 slot is free again.
    const moved = await act({ token: asha.token }, {
      id: booked.body.id,
      action: "reschedule",
      slotId: SLOT.shivam1900.id,
    });
    expect(moved.status, moved.text).toBe(200);
    expect(moved.body).toMatchObject({ id: booked.body.id, slotId: SLOT.shivam1900.id, status: "pending", mode: "video" });
    expect(await slotBooked(SLOT.shivam1800.id)).toBe(false);
    expect(await slotBooked(SLOT.shivam1900.id)).toBe(true);

    const after = await freeSlots(SHIVAM.id);
    expect(after.body.map((s: Row) => s.id)).toEqual([SLOT.shivam1800.id, SLOT.shivam2000.id]);

    // Another patient can now take the freed slot.
    const taken = await book({ user: OTHER_PATIENT }, { ...VIDEO_BOOKING, slotId: SLOT.shivam1800.id });
    expect(taken.status, taken.text).toBe(201);
    expect(taken.body.patientUserId).toBe(OTHER_PATIENT.id);
  });

  it("a patient cannot book a slot in the past (T2)", async () => {
    const res = await book({ user: OTHER_PATIENT }, { ...VIDEO_BOOKING, slotId: SLOT.shivamPast.id });
    expect(res).toMatchObject({ status: 400, body: anError });
    expect(await db.appointment.findMany()).toEqual([]);
  });

  it("the website still books with its old body and cookie session: a clinic visit (T5)", async () => {
    const res = await book({ web: OTHER_PATIENT }, {
      doctorId: SHIVAM.id,
      slotId: SLOT.shivam2000.id,
      patientPhone: "9000000002",
      reason: "Acidity",
    });
    expect(res.status, res.text).toBe(201);
    expect(res.body).toMatchObject({ mode: "clinic", departmentId: null, consentAt: null, patientUserId: OTHER_PATIENT.id });
  });
});

// ---------------------------------------------------------------- journey 2

describe("Journey 2 (T3, T4, S1a, S3a): the visit's doctor runs the consult; nobody else can", () => {
  async function bookedVisit() {
    const res = await book({ user: OTHER_PATIENT }, { ...VIDEO_BOOKING, slotId: SLOT.shivam1900.id });
    expect(res.status, res.text).toBe(201);
    return res.body.id as string;
  }

  it("Dr. Shivam lists the visit, joins inside the window with the patient in one room, then marks it completed", async () => {
    const id = await bookedVisit();

    const list = await listAppointments({ user: DR_SHIVAM });
    expect(list.status).toBe(200);
    expect(list.body.map((a: Row) => [a.id, a.patientName, a.mode, a.status, a.slot, a.videoOpensAt])).toEqual([
      [id, "Other Patient", "video", "pending", { date: "2031-03-11", time: "19:00" }, S1900_OPENS],
    ]);
    // Dr. Akanksha's list does not show Dr. Shivam's patient.
    const otherList = await listAppointments({ user: DR_AKANKSHA });
    expect(otherList.body).toEqual([]);

    // Five minutes before Join opens: too early for both.
    at("2031-03-11T13:10:00.000Z");
    const early = await consultToken({ user: DR_SHIVAM }, id);
    expect(early).toMatchObject({ status: 409, body: { code: "TOO_EARLY", opensAt: S1900_OPENS } });

    // 18:50 in Lucknow: inside the window.
    at("2031-03-11T13:20:00.000Z");
    const doctorPass = await consultToken({ user: DR_SHIVAM }, id);
    const patientPass = await consultToken({ user: OTHER_PATIENT }, id);
    expect(doctorPass.status, doctorPass.text).toBe(200);
    expect(patientPass.status, patientPass.text).toBe(200);
    expect(doctorPass.body).toMatchObject({ url: LIVEKIT_URL, roomName: "consult-" + id, identity: "doctor-" + SHIVAM.id, expiresAt: "2031-03-11T14:30:00.000Z" });
    expect(patientPass.body).toMatchObject({ url: LIVEKIT_URL, roomName: "consult-" + id, identity: "patient-" + OTHER_PATIENT.id });
    expect(livekitClaims(doctorPass.body.token)).toMatchObject({ sub: "doctor-" + SHIVAM.id, video: { room: "consult-" + id, roomJoin: true } });
    expect(livekitClaims(patientPass.body.token)).toMatchObject({ sub: "patient-" + OTHER_PATIENT.id, video: { room: "consult-" + id, roomJoin: true } });

    const done = await act({ user: DR_SHIVAM }, { id, action: "complete" });
    expect(done.status, done.text).toBe(200);
    expect(done.body).toMatchObject({ id, status: "completed" });
    expect((await appointmentRow(id))?.status).toBe("completed");

    // A finished consult gives nobody a pass.
    expect(await consultToken({ user: DR_SHIVAM }, id)).toMatchObject({ status: 409, body: { code: "NOT_ACTIVE" } });
    expect(await consultToken({ user: OTHER_PATIENT }, id)).toMatchObject({ status: 409, body: { code: "NOT_ACTIVE" } });
  });

  it("inside the window, the other doctor, the admin and another patient get 403 and no pass", async () => {
    const id = await bookedVisit();
    at("2031-03-11T13:20:00.000Z");

    // No sign-in at all first: a web session set below would answer for it.
    expect(await consultToken(null, id)).toMatchObject({ status: 401 });
    for (const auth of [{ user: DR_AKANKSHA }, { user: ADMIN }, { user: THIRD_PATIENT }, { web: ADMIN }] as Auth[]) {
      const res = await consultToken(auth, id);
      expect(res, JSON.stringify(auth)).toMatchObject({ status: 403, body: anError });
      expect(res.body.token).toBeUndefined();
    }
  });

  it("the other doctor cannot complete, mark no-show, cancel or move Dr. Shivam's visit (T3)", async () => {
    const id = await bookedVisit();
    at("2031-03-11T13:20:00.000Z");

    for (const action of ["complete", "no-show", "cancel"]) {
      const res = await act({ user: DR_AKANKSHA }, { id, action });
      expect(res, action).toMatchObject({ status: 403, body: anError });
    }
    const move = await act({ user: DR_AKANKSHA }, { id, action: "reschedule", slotId: SLOT.shivam2000.id });
    expect(move).toMatchObject({ status: 403, body: anError });
    expect((await appointmentRow(id))).toMatchObject({ status: "pending", slotId: SLOT.shivam1900.id });
  });

  it("the doctor adds and removes their own free slot; the other doctor cannot touch it (T3)", async () => {
    const added = await api(schedulesPOST, "/api/schedules", "POST", { user: DR_SHIVAM }, {
      doctorId: SHIVAM.id,
      date: "2031-03-12",
      time: "10:00",
    });
    expect(added.status, added.text).toBe(201);
    expect(added.body).toMatchObject({ doctorId: SHIVAM.id, date: "2031-03-12", time: "10:00", booked: false });

    const foreignAdd = await api(schedulesPOST, "/api/schedules", "POST", { user: DR_AKANKSHA }, {
      doctorId: SHIVAM.id,
      date: "2031-03-12",
      time: "11:00",
    });
    expect(foreignAdd).toMatchObject({ status: 403, body: anError });

    const foreignDelete = await api(schedulesDELETE, "/api/schedules?id=" + added.body.id, "DELETE", { user: DR_AKANKSHA });
    expect(foreignDelete).toMatchObject({ status: 403, body: anError });
    expect(await db.scheduleSlot.findUnique({ where: { id: added.body.id } })).not.toBeNull();

    const removed = await api(schedulesDELETE, "/api/schedules?id=" + added.body.id, "DELETE", { user: DR_SHIVAM });
    expect(removed).toMatchObject({ status: 200, body: { success: true } });
    expect(await db.scheduleSlot.findUnique({ where: { id: added.body.id } })).toBeNull();
  });

  it("with no video keys, the visit's doctor inside the window gets VIDEO_NOT_CONFIGURED, not a failure (T4)", async () => {
    const id = await bookedVisit();
    at("2031-03-11T13:20:00.000Z");
    unconfigureVideo();

    const res = await consultToken({ user: DR_SHIVAM }, id);
    expect(res).toEqual({
      status: 503,
      body: { code: "VIDEO_NOT_CONFIGURED", error: "Video consults are not set up yet." },
      text: expect.any(String),
    });
  });
});

// ---------------------------------------------------------------- journey 3

describe("Journey 3 (T2): consent, double booking and final visits", () => {
  it.each([
    ["no consent field", {}],
    ["consent false", { consent: false }],
    ["consent as the string true", { consent: "true" }],
  ])("a video consult with %s is refused with 400 and the slot stays free", async (_label, extra) => {
    const { consent: _c, ...withoutConsent } = VIDEO_BOOKING;
    const res = await book({ user: OTHER_PATIENT }, { ...withoutConsent, ...extra });
    expect(res).toMatchObject({ status: 400, body: anError });
    expect(await db.appointment.findMany()).toEqual([]);
    expect(await slotBooked(SLOT.shivam1800.id)).toBe(false);
  });

  it("two patients booking the same slot at the same moment: one 201, one 409, one visit stored", async () => {
    const results = await Promise.all([
      book({ user: OTHER_PATIENT }, VIDEO_BOOKING),
      book({ user: THIRD_PATIENT }, VIDEO_BOOKING),
    ]);
    expect(results.map((r) => r.status).sort(), JSON.stringify(results)).toEqual([201, 409]);
    const loser = results.find((r) => r.status === 409)!;
    expect(loser.body).toEqual(anError);
    const winner = results.find((r) => r.status === 201)!;
    const stored = await db.appointment.findMany();
    expect(stored.map((a) => [a.id, a.slotId, a.patientUserId])).toEqual([
      [winner.body.id, SLOT.shivam1800.id, winner.body.patientUserId],
    ]);
  });

  it("two patients moving onto the same free slot at the same moment: one wins, the other keeps their old slot", async () => {
    const a = await book({ user: OTHER_PATIENT }, { ...VIDEO_BOOKING, slotId: SLOT.shivam1800.id });
    const b = await book({ user: THIRD_PATIENT }, { ...VIDEO_BOOKING, slotId: SLOT.shivam1900.id });
    const results = await Promise.all([
      act({ user: OTHER_PATIENT }, { id: a.body.id, action: "reschedule", slotId: SLOT.shivam2000.id }),
      act({ user: THIRD_PATIENT }, { id: b.body.id, action: "reschedule", slotId: SLOT.shivam2000.id }),
    ]);
    expect(results.map((r) => r.status).sort(), JSON.stringify(results)).toEqual([200, 409]);
    const rows = await db.appointment.findMany();
    expect(rows.filter((r) => r.slotId === SLOT.shivam2000.id)).toHaveLength(1);
    // Exactly one old slot was freed, and the winner's new slot is booked.
    expect(await slotBooked(SLOT.shivam2000.id)).toBe(true);
    const freed = [await slotBooked(SLOT.shivam1800.id), await slotBooked(SLOT.shivam1900.id)].sort();
    expect(freed).toEqual([false, true]);
  });

  it("a patient cannot cancel or move a visit the doctor marked completed", async () => {
    const booked = await book({ user: OTHER_PATIENT }, { ...VIDEO_BOOKING, slotId: SLOT.shivam1900.id });
    at("2031-03-11T13:20:00.000Z");
    expect((await act({ user: DR_SHIVAM }, { id: booked.body.id, action: "complete" })).status).toBe(200);

    const cancel = await act({ user: OTHER_PATIENT }, { id: booked.body.id, action: "cancel" });
    expect(cancel).toMatchObject({ status: 409, body: anError });
    const move = await act({ user: OTHER_PATIENT }, { id: booked.body.id, action: "reschedule", slotId: SLOT.shivam2000.id });
    expect(move).toMatchObject({ status: 409, body: anError });
    expect(await appointmentRow(booked.body.id)).toMatchObject({ status: "completed", slotId: SLOT.shivam1900.id });
    expect(await slotBooked(SLOT.shivam1900.id)).toBe(true);
    expect(await slotBooked(SLOT.shivam2000.id)).toBe(false);
  });

  it("a patient cannot cancel another patient's visit", async () => {
    const booked = await book({ user: OTHER_PATIENT }, VIDEO_BOOKING);
    const res = await act({ user: THIRD_PATIENT }, { id: booked.body.id, action: "cancel" });
    expect(res).toMatchObject({ status: 403, body: anError });
    expect((await appointmentRow(booked.body.id))?.status).toBe("pending");
  });
});

// ---------------------------------------------------------------- journey 4

function sign(secret: string, text: string): string {
  return createHmac("sha256", secret).update(text).digest("hex");
}

function verify(auth: Auth, appointmentId: string, orderId: string, paymentId: string) {
  return api(verifyPOST, "/api/payments/verify", "POST", auth, {
    razorpay_order_id: orderId,
    razorpay_payment_id: paymentId,
    razorpay_signature: sign(RAZORPAY_KEY_SECRET, orderId + "|" + paymentId),
    appointmentId,
  });
}

function webhook(event: Row) {
  const raw = JSON.stringify(event);
  return call(
    webhookPOST,
    new Request("http://localhost:3000/api/payments/webhook", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-razorpay-signature": sign(RAZORPAY_WEBHOOK_SECRET, raw),
      },
      body: raw,
    })
  );
}

const captured = (orderId: string, paymentId: string) => ({
  event: "payment.captured",
  payload: { payment: { entity: { order_id: orderId, id: paymentId } } },
});

describe("Journey 4 (T5, S1b): a plan waits for payment; a payment never revives a cancelled visit", () => {
  beforeEach(() => {
    vi.stubEnv("RAZORPAY_KEY_SECRET", RAZORPAY_KEY_SECRET);
    vi.stubEnv("RAZORPAY_WEBHOOK_SECRET", RAZORPAY_WEBHOOK_SECRET);
  });

  it("a plan request is pending and unpaid at the plan's price, whatever the body says, until the payment is captured", async () => {
    const res = await api(subscriptionsPOST, "/api/subscriptions", "POST", { user: OTHER_PATIENT }, {
      planId: PLAN.id,
      patientPhone: "9000000002",
      price: 0,
      status: "active",
      paymentStatus: "paid",
    });
    expect(res.status, res.text).toBe(201);
    expect(res.body).toMatchObject({
      planId: PLAN.id,
      planName: "Liver Care Plan",
      patientUserId: OTHER_PATIENT.id,
      price: 4999,
      amountPaise: 499900,
      status: "pending",
      paymentStatus: "unpaid",
    });

    const mine = await api(mySubscriptionsGET, "/api/subscriptions/me", "GET", { user: OTHER_PATIENT });
    expect(mine.body.map((s: Row) => [s.id, s.status, s.paymentStatus])).toEqual([[res.body.id, "pending", "unpaid"]]);

    // Asking again while it waits is refused; nothing new is stored.
    const again = await api(subscriptionsPOST, "/api/subscriptions", "POST", { user: OTHER_PATIENT }, { planId: PLAN.id });
    expect(again).toMatchObject({ status: 409, body: anError });
    expect(await db.subscription.findMany()).toHaveLength(1);

    // A failed payment leaves it waiting; a captured one makes it active.
    // No route creates a plan order yet, so the order id is set on the row
    // the way a payment flow would record it.
    await db.subscription.update({ where: { id: res.body.id }, data: { razorpayOrderId: "order_plan_1" } });
    expect((await webhook({ event: "payment.failed", payload: { payment: { entity: { order_id: "order_plan_1" } } } })).status).toBe(200);
    expect(await db.subscription.findUnique({ where: { id: res.body.id } })).toMatchObject({ status: "pending", paymentStatus: "unpaid" });

    expect((await webhook(captured("order_plan_1", "pay_plan_1"))).status).toBe(200);
    expect(await db.subscription.findUnique({ where: { id: res.body.id } })).toMatchObject({
      status: "active",
      paymentStatus: "paid",
      razorpayPaymentId: "pay_plan_1",
    });
  });

  it("only the admin lists every subscription; a patient and a doctor get 403", async () => {
    await api(subscriptionsPOST, "/api/subscriptions", "POST", { user: OTHER_PATIENT }, { planId: PLAN.id });
    expect((await api(subscriptionsGET, "/api/subscriptions", "GET", { user: OTHER_PATIENT })).status).toBe(403);
    expect((await api(subscriptionsGET, "/api/subscriptions", "GET", { user: DR_SHIVAM })).status).toBe(403);
    const all = await api(subscriptionsGET, "/api/subscriptions", "GET", { user: ADMIN });
    expect(all.body.map((s: Row) => [s.patientUserId, s.status])).toEqual([[OTHER_PATIENT.id, "pending"]]);
  });

  it("a cancelled visit: no order is made, verify answers 409, and the webhook leaves it cancelled; the payment is recorded", async () => {
    const booked = await book({ user: OTHER_PATIENT }, VIDEO_BOOKING);
    await db.appointment.update({ where: { id: booked.body.id }, data: { razorpayOrderId: "order_visit_1", paymentStatus: "created" } });
    const cancelled = await act({ user: OTHER_PATIENT }, { id: booked.body.id, action: "cancel" });
    expect(cancelled.body.status).toBe("cancelled");

    const order = await api(createOrderPOST, "/api/payments/create-order", "POST", { web: OTHER_PATIENT }, { appointmentId: booked.body.id });
    expect(order).toMatchObject({ status: 409, body: anError });

    const verified = await verify({ web: OTHER_PATIENT }, booked.body.id, "order_visit_1", "pay_visit_1");
    expect(verified).toMatchObject({ status: 409, body: anError });
    expect(await appointmentRow(booked.body.id)).toMatchObject({ status: "cancelled", paymentStatus: "paid", razorpayPaymentId: "pay_visit_1" });

    expect((await webhook(captured("order_visit_1", "pay_visit_1"))).status).toBe(200);
    expect(await appointmentRow(booked.body.id)).toMatchObject({ status: "cancelled", paymentStatus: "paid" });
    expect(await slotBooked(SLOT.shivam1800.id)).toBe(false);
  });

  /** Record a Razorpay order on the visit, as POST /api/payments/create-order does. */
  async function withOrder(appointmentId: string, orderId: string) {
    await db.appointment.update({
      where: { id: appointmentId },
      data: { razorpayOrderId: orderId, paymentStatus: "created", amountPaise: 60000 },
    });
  }

  it("a pending visit paid through verify for its own order becomes confirmed and paid", async () => {
    const booked = await book({ user: OTHER_PATIENT }, VIDEO_BOOKING);
    await withOrder(booked.body.id, "order_visit_2");
    const res = await verify({ web: OTHER_PATIENT }, booked.body.id, "order_visit_2", "pay_visit_2");
    expect(res).toMatchObject({ status: 200, body: { success: true, appointmentId: booked.body.id, status: "confirmed", paymentStatus: "paid" } });
    expect(await appointmentRow(booked.body.id)).toMatchObject({ status: "confirmed", paymentStatus: "paid", razorpayOrderId: "order_visit_2" });
  });

  // Advisory SEC8: verify answers 409 for a visit that is already confirmed.
  // RED today: the conditional update only accepts a pending visit.
  it("SEC8: paying for a visit the clinic already confirmed (unpaid) answers 200 and records the payment", async () => {
    const booked = await book({ user: OTHER_PATIENT }, VIDEO_BOOKING);
    const confirmed = await act({ user: ADMIN }, { id: booked.body.id, status: "confirmed" });
    expect(confirmed.body).toMatchObject({ status: "confirmed", paymentStatus: "unpaid" });
    await withOrder(booked.body.id, "order_visit_3");

    const res = await verify({ web: OTHER_PATIENT }, booked.body.id, "order_visit_3", "pay_visit_3");
    expect(res.status, res.text).toBe(200);
    expect(res.body).toMatchObject({ success: true, status: "confirmed", paymentStatus: "paid" });
    expect(await appointmentRow(booked.body.id)).toMatchObject({ status: "confirmed", paymentStatus: "paid", razorpayPaymentId: "pay_visit_3" });
  });

  // Advisory SEC8, the retry case: the app sends the same verify twice.
  // RED today: the second call finds the visit confirmed and answers 409.
  it("SEC8: the same payment verified twice answers 200 both times", async () => {
    const booked = await book({ user: OTHER_PATIENT }, VIDEO_BOOKING);
    await withOrder(booked.body.id, "order_visit_4");
    const first = await verify({ web: OTHER_PATIENT }, booked.body.id, "order_visit_4", "pay_visit_4");
    expect(first.status, first.text).toBe(200);
    const second = await verify({ web: OTHER_PATIENT }, booked.body.id, "order_visit_4", "pay_visit_4");
    expect(second.status, second.text).toBe(200);
    expect(second.body).toMatchObject({ success: true, status: "confirmed", paymentStatus: "paid" });
  });

  // S2: verify trusts any validly signed order and payment pair.
  it("S2: an order id that is not the visit's own order is refused and the visit stays unpaid", async () => {
    const booked = await book({ user: OTHER_PATIENT }, VIDEO_BOOKING);
    await withOrder(booked.body.id, "order_visit_5");
    const res = await verify({ web: OTHER_PATIENT }, booked.body.id, "order_someone_else", "pay_visit_5");
    expect(res).toMatchObject({ status: 400, body: anError });
    expect(await appointmentRow(booked.body.id)).toMatchObject({ status: "pending", paymentStatus: "created", razorpayPaymentId: null });
  });

  // RED today: with no order recorded on the visit, any signed pair confirms it.
  it("S2: a visit with no order recorded refuses any signed order and stays unpaid", async () => {
    const booked = await book({ user: OTHER_PATIENT }, VIDEO_BOOKING);
    const res = await verify({ web: OTHER_PATIENT }, booked.body.id, "order_from_another_visit", "pay_visit_6");
    expect(res.status, res.text).toBe(400);
    expect(res.body).toEqual(anError);
    expect(await appointmentRow(booked.body.id)).toMatchObject({ status: "pending", paymentStatus: "unpaid", razorpayPaymentId: null, razorpayOrderId: null });
  });

  // RED today: verify never compares the caller with the visit's patient.
  it("S2: another patient confirming this visit's own order is refused and the visit stays unpaid", async () => {
    const booked = await book({ user: OTHER_PATIENT }, VIDEO_BOOKING);
    await withOrder(booked.body.id, "order_visit_7");
    const res = await verify({ web: THIRD_PATIENT }, booked.body.id, "order_visit_7", "pay_visit_7");
    expect(res.status, res.text).toBe(403);
    expect(res.body).toEqual(anError);
    expect(await appointmentRow(booked.body.id)).toMatchObject({ status: "pending", paymentStatus: "created", razorpayPaymentId: null });
  });
});

// ---------------------------------------------------------------- journey 5

describe("Journey 5: GET /api/me answers with the caller's own data only", () => {
  it("a signed-up patient gets exactly their own record, phone included", async () => {
    const asha = await signUp("asha@example.com", "asha-pass-123", "9876543210");
    const res = await me({ token: asha.token });
    expect(res).toMatchObject({ status: 200 });
    expect(res.body).toEqual({
      id: asha.id,
      name: "Asha Verma",
      email: "asha@example.com",
      role: "PATIENT",
      doctorId: null,
      phone: "9876543210",
      doctor: null,
    });
    expect(res.text).not.toContain("passwordHash");
    expect(res.text).not.toContain("9000000002");
  });

  it("a doctor gets their own doctor record; the other doctor gets theirs", async () => {
    const shivam = await me({ user: DR_SHIVAM });
    expect(shivam.body).toMatchObject({ id: DR_SHIVAM.id, role: "DOCTOR", doctorId: SHIVAM.id, phone: "9000000010", doctor: { id: SHIVAM.id, name: "Dr. Shivam Bajpai", fee: 600 } });
    const akanksha = await me({ user: DR_AKANKSHA });
    expect(akanksha.body).toMatchObject({ id: DR_AKANKSHA.id, doctorId: AKANKSHA.id, phone: "9000000011", doctor: { id: AKANKSHA.id, fee: 500 } });
  });

  it("a patient token that claims a doctor link still answers as the stored patient", async () => {
    const res = await me({ user: { ...OTHER_PATIENT, role: "DOCTOR", doctorId: SHIVAM.id } });
    expect(res.body).toEqual({
      id: OTHER_PATIENT.id,
      name: "Other Patient",
      email: "other@example.com",
      role: "PATIENT",
      doctorId: null,
      phone: "9000000002",
      doctor: null,
    });
  });

  it("no token, a forged token or an unknown user: 401", async () => {
    expect((await me(null)).status).toBe(401);
    expect((await me({ token: "eyJpZCI6InVzZXJfb3RoZXIifQ.forged" })).status).toBe(401);
    expect((await me({ user: { ...OTHER_PATIENT, id: "user_gone" } })).status).toBe(401);
  });
});

// ---------------------------------------------------------------- advisories

describe("Advisory SEC2: a password change ends the old mobile sessions", () => {
  async function changePassword() {
    const asha = await signUp("asha@example.com", "asha-pass-123", "9876543210");
    expect((await me({ token: asha.token })).status).toBe(200);
    const changed = await api(passwordPOST, "/api/auth/password", "POST", { token: asha.token }, {
      currentPassword: "asha-pass-123",
      newPassword: "asha-new-pass-456",
    });
    expect(changed).toMatchObject({ status: 200, body: { success: true } });
    return asha;
  }

  it("after the change the old password is refused and the new one signs in", async () => {
    await changePassword();
    expect((await login("asha@example.com", "asha-pass-123")).status).toBe(401);
    const fresh = await login("asha@example.com", "asha-new-pass-456");
    expect(fresh.status).toBe(200);
    expect((await me({ token: fresh.body.token })).status).toBe(200);
  });

  it("after the change the token signed before it is refused by /api/me and by booking", async () => {
    const asha = await changePassword();
    const fresh = await login("asha@example.com", "asha-new-pass-456");
    expect((await me({ token: fresh.body.token })).status).toBe(200);

    // RED today: the token is a stateless HMAC with a 30-day expiry and no
    // link to the password, so a stolen phone keeps the account.
    const old = await me({ token: asha.token });
    expect(old.status, "the token signed before the password change still opens /api/me").toBe(401);
    const oldBooking = await book({ token: asha.token }, VIDEO_BOOKING);
    expect(oldBooking.status).toBe(401);
    expect(await db.appointment.findMany()).toEqual([]);
  });
});

// ---------------------------------------------------------------- survey findings

describe("W1 (T3): a doctor removes their own free time after a booking on it was cancelled", () => {
  // RED today: DELETE answers 400 because the cancelled visit still names the slot.
  it("book, the patient cancels, the doctor removes the time: 200, and it is no longer offered or bookable", async () => {
    const booked = await book({ user: OTHER_PATIENT }, VIDEO_BOOKING);
    expect(booked.status, booked.text).toBe(201);
    const cancelled = await act({ user: OTHER_PATIENT }, { id: booked.body.id, action: "cancel" });
    expect(cancelled.body.status).toBe("cancelled");
    expect((await freeSlots(SHIVAM.id)).body.map((x: Row) => x.id)).toContain(SLOT.shivam1800.id);

    const removed = await api(schedulesDELETE, "/api/schedules?id=" + SLOT.shivam1800.id, "DELETE", { user: DR_SHIVAM });
    expect(removed.status, removed.text).toBe(200);
    expect(removed.body).toEqual({ success: true });

    const offered = await freeSlots(SHIVAM.id);
    expect(offered.body.map((x: Row) => [x.date, x.time])).toEqual([
      ["2031-03-11", "19:00"],
      ["2031-03-11", "20:00"],
    ]);
    const again = await book({ user: THIRD_PATIENT }, VIDEO_BOOKING);
    expect([404, 409]).toContain(again.status);
    expect(again.body).toEqual(anError);
    const visits = await db.appointment.findMany();
    expect(visits.map((v) => [v.patientUserId, v.status])).toEqual([[OTHER_PATIENT.id, "cancelled"]]);
  });
});

describe("S1: a token keeps no power the database took away", () => {
  async function bookedVisit() {
    const res = await book({ user: OTHER_PATIENT }, { ...VIDEO_BOOKING, slotId: SLOT.shivam1900.id });
    expect(res.status, res.text).toBe(201);
    return res.body.id as string;
  }

  /** Dr. Shivam's own token still works before the change (the green control). */
  it("control: with the account unchanged, the doctor token completes, adds a slot and gets a pass", async () => {
    const id = await bookedVisit();
    at("2031-03-11T13:20:00.000Z");
    expect((await consultToken({ user: DR_SHIVAM }, id)).status).toBe(200);
    expect((await api(schedulesPOST, "/api/schedules", "POST", { user: DR_SHIVAM }, { doctorId: SHIVAM.id, date: "2031-03-12", time: "10:00" })).status).toBe(201);
    expect((await act({ user: DR_SHIVAM }, { id, action: "complete" })).status).toBe(200);
  });

  it.each([
    ["the account was turned into a patient", { role: "PATIENT", doctorId: null }],
    ["the account's doctor link was removed", { doctorId: null }],
  ])("RED today: %s; the old DOCTOR token is refused for a pass, a new slot and completing a visit", async (_label, change) => {
    const id = await bookedVisit();
    await db.user.update({ where: { id: DR_SHIVAM.id }, data: change });
    at("2031-03-11T13:20:00.000Z");

    const pass = await consultToken({ user: DR_SHIVAM }, id);
    expect(pass.status, pass.text).toBe(403);
    expect(pass.body.token).toBeUndefined();

    const slot = await api(schedulesPOST, "/api/schedules", "POST", { user: DR_SHIVAM }, { doctorId: SHIVAM.id, date: "2031-03-12", time: "10:00" });
    expect(slot.status, slot.text).toBe(403);
    expect(await db.scheduleSlot.findMany({ where: { date: "2031-03-12" } })).toEqual([]);

    const done = await act({ user: DR_SHIVAM }, { id, action: "complete" });
    expect(done.status, done.text).toBe(403);
    expect((await appointmentRow(id))?.status).toBe("pending");
  });

  // RED today: the route trusts the signed token and books for a user row that is gone.
  it("RED today: a token for a deleted user gets 401 on booking and nothing is stored", async () => {
    await db.user.delete({ where: { id: THIRD_PATIENT.id } });
    const res = await book({ user: THIRD_PATIENT }, VIDEO_BOOKING);
    expect(res.status, res.text).toBe(401);
    expect(await db.appointment.findMany()).toEqual([]);
    expect(await slotBooked(SLOT.shivam1800.id)).toBe(false);
  });
});

describe("S3: booking and plan requests check the phone and the reason", () => {
  const BAD_PHONES = ["123", "98765abc43", "+91 98765 43210;ext=1", "1234567890123456", "++919876543210"];

  it.each(BAD_PHONES)("RED today: booking with phone %j answers 400 and the slot stays free", async (phone) => {
    const res = await book({ user: OTHER_PATIENT }, { ...VIDEO_BOOKING, patientPhone: phone });
    expect(res.status, res.text).toBe(400);
    expect(res.body).toEqual(anError);
    expect(await db.appointment.findMany()).toEqual([]);
    expect(await slotBooked(SLOT.shivam1800.id)).toBe(false);
  });

  it.each(BAD_PHONES)("RED today: a plan request with phone %j answers 400 and nothing is stored", async (phone) => {
    const res = await api(subscriptionsPOST, "/api/subscriptions", "POST", { user: OTHER_PATIENT }, { planId: PLAN.id, patientPhone: phone });
    expect(res.status, res.text).toBe(400);
    expect(res.body).toEqual(anError);
    expect(await db.subscription.findMany()).toEqual([]);
  });

  it("RED today: a reason of 501 characters answers 400 and the slot stays free", async () => {
    const res = await book({ user: OTHER_PATIENT }, { ...VIDEO_BOOKING, reason: "a".repeat(501) });
    expect(res.status, res.text).toBe(400);
    expect(res.body).toEqual(anError);
    expect(await db.appointment.findMany()).toEqual([]);
  });

  it.each([
    ["9876543210", "a".repeat(500)],
    ["+919876543210", "Fatty liver follow-up"],
    ["1234567", "short"],
  ])("a phone of %j with a reason that fits still books", async (phone, reason) => {
    const res = await book({ user: OTHER_PATIENT }, { ...VIDEO_BOOKING, patientPhone: phone, reason });
    expect(res.status, res.text).toBe(201);
    expect(res.body).toMatchObject({ patientPhone: phone, reason });
  });

  it("a 10-digit phone still requests a plan", async () => {
    const res = await api(subscriptionsPOST, "/api/subscriptions", "POST", { user: OTHER_PATIENT }, { planId: PLAN.id, patientPhone: "9876543210" });
    expect(res.status, res.text).toBe(201);
    expect(res.body).toMatchObject({ patientPhone: "9876543210", status: "pending" });
  });
});
