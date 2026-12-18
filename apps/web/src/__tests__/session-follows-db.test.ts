import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import bcrypt from "bcryptjs";
import { GET as meGET } from "@/app/api/me/route";
import {
  GET as appointmentsGET,
  POST as appointmentsPOST,
} from "@/app/api/appointments/route";
import { GET as subscriptionsGET } from "@/app/api/subscriptions/route";
import { POST as passwordPOST } from "@/app/api/auth/password/route";
import { authOptions } from "@/lib/auth";
import type { MobileUser } from "@/lib/mobile-auth";
import { db, resetFakeDb, type Row } from "./fake-db";
import {
  getServerSessionMock,
  makeRequest,
  mockServerSession,
  type TestRequestOptions,
} from "./helpers";

// Row s1.c1 (bug): a website session obeys the database exactly like the
// mobile token. After a password change, or once the user row is gone, an
// older web session is refused; role and doctor link come from the row.
//
// Every route is the real handler against the in-memory fake of the Prisma
// client. A website session is faked two ways:
// - the way the existing suites do it (mockServerSession with id, role and
//   doctorId and no token version: a cookie from before this change, which
//   counts as version 0);
// - through the real next-auth callbacks of authOptions: the credentials
//   authorize, then signIn and jwt at sign-in, then jwt and session on every
//   request, exactly as next-auth runs them for a JWT session. Whatever the
//   fix writes into the cookie at sign-in reaches getRequestUser this way.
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

// Test-only passwords for the in-memory fake; no real account uses them.
const PATIENT_PASSWORD = "patient-old-pass-1";
const PATIENT_NEW_PASSWORD = "patient-new-pass-2";
const DOCTOR_PASSWORD = "doctor-pass-1";

const PATIENT: MobileUser = {
  id: "user_patient",
  email: "patient@example.com",
  name: "Test Patient",
  role: "PATIENT",
  doctorId: null,
};
const OTHER_PATIENT: MobileUser = {
  id: "user_other",
  email: "other@example.com",
  name: "Other Patient",
  role: "PATIENT",
  doctorId: null,
};
const GOOGLE_PATIENT: MobileUser = {
  id: "user_google",
  email: "google.patient@example.com",
  name: "Google Patient",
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

// Slot times are Lucknow clinic time (UTC+05:30). Now is Friday 1 March 2030,
// 06:30 UTC (12:00 in Lucknow); every slot below is ahead of it.
const NOW = "2030-03-01T06:30:00.000Z";
const SLOT = {
  free: { id: "slot_shivam_0311_1800", doctorId: SHIVAM.id, date: "2030-03-11", time: "18:00" },
  shivamBooked: { id: "slot_shivam_0311_1900", doctorId: SHIVAM.id, date: "2030-03-11", time: "19:00" },
  akankshaBooked: { id: "slot_akanksha_0311_1800", doctorId: AKANKSHA.id, date: "2030-03-11", time: "18:00" },
};
const VISIT_SHIVAM = "visit_other_with_shivam";
const VISIT_AKANKSHA = "visit_other_with_akanksha";

async function seedUser(
  user: MobileUser,
  password: string | null,
  tokenVersion = 0
) {
  await db.user.create({
    data: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      doctorId: user.doctorId ?? null,
      phone: "9000000001",
      tokenVersion,
      // Cost 4 keeps the seed fast; bcrypt.compare reads the cost from the hash.
      passwordHash: password === null ? null : bcrypt.hashSync(password, 4),
    },
  });
}

async function userRow(id: string): Promise<Row | null> {
  return db.user.findUnique({ where: { id } });
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(NOW));
  resetFakeDb();
  await db.doctor.create({ data: SHIVAM });
  await db.doctor.create({ data: AKANKSHA });
  await seedUser(PATIENT, PATIENT_PASSWORD);
  await seedUser(OTHER_PATIENT, "other-pass-1");
  await seedUser(ADMIN, "admin-pass-1");
  await seedUser(DR_SHIVAM, DOCTOR_PASSWORD);
  await db.scheduleSlot.create({ data: { ...SLOT.free, booked: false } });
  await db.scheduleSlot.create({ data: { ...SLOT.shivamBooked, booked: true } });
  await db.scheduleSlot.create({ data: { ...SLOT.akankshaBooked, booked: true } });
  for (const [id, slot] of [
    [VISIT_SHIVAM, SLOT.shivamBooked],
    [VISIT_AKANKSHA, SLOT.akankshaBooked],
  ] as const) {
    await db.appointment.create({
      data: {
        id,
        doctorId: slot.doctorId,
        slotId: slot.id,
        patientUserId: OTHER_PATIENT.id,
        patientName: OTHER_PATIENT.name,
        patientEmail: OTHER_PATIENT.email,
        patientPhone: "9000000002",
        status: "confirmed",
      },
    });
  }
  await db.plan.create({
    data: {
      id: "plan_liver_care",
      name: "Liver Care Plan",
      description: "A year of liver follow-up.",
      price: 4999,
      durationMonths: 12,
      features: ["4 consults"],
      highlights: [],
    },
  });
  await db.subscription.create({
    data: {
      id: "sub_other",
      planId: "plan_liver_care",
      planName: "Liver Care Plan",
      patientUserId: OTHER_PATIENT.id,
      patientName: OTHER_PATIENT.name,
      patientEmail: OTHER_PATIENT.email,
      patientPhone: "9000000002",
      price: 4999,
      startDate: "2030-01-01",
      endDate: "2031-01-01",
      status: "active",
      paymentStatus: "paid",
      amountPaise: 499900,
    },
  });
});

afterEach(() => {
  vi.useRealTimers();
});

// ---------------------------------------------------------------- web session

/** A website session the way the existing suites fake it: no token version. */
function oldStyleWebSession(user: Partial<MobileUser> & { id: string }) {
  mockServerSession({
    user: {
      id: user.id,
      email: user.email ?? null,
      name: user.name ?? null,
      role: user.role,
      doctorId: user.doctorId ?? null,
    },
  });
}

/** What the session cookie holds: the jwt callback's token, encoded as JSON. */
type Cookie = { token: Record<string, any> };

const callbacks = authOptions.callbacks as Required<
  NonNullable<typeof authOptions.callbacks>
>;
const SESSION_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

function asJson(value: unknown): Record<string, any> {
  return JSON.parse(JSON.stringify(value ?? {}));
}

/** The credentials provider's own authorize, as next-auth calls it. */
function credentialsAuthorize() {
  const provider = authOptions.providers.find((p) => p.id === "credentials") as any;
  if (!provider) throw new Error("test setup: authOptions has no credentials provider");
  return (provider.options?.authorize ?? provider.authorize) as (
    credentials: Record<string, string>,
    req: unknown
  ) => Promise<any>;
}

/**
 * The website's email and password sign-in, as next-auth runs it: authorize,
 * then the signIn callback, then the jwt callback writes the cookie. Null when
 * the sign-in is refused.
 */
async function webSignIn(email: string, password: string): Promise<Cookie | null> {
  const credentials = { email, password };
  const user = await credentialsAuthorize()(credentials, {
    query: {},
    body: credentials,
    headers: {},
    method: "POST",
  });
  if (!user) return null;
  const account = { providerAccountId: user.id, type: "credentials", provider: "credentials" };
  const allowed = await callbacks.signIn({ user, account, credentials } as any);
  if (allowed !== true) return null;
  const token = await callbacks.jwt({
    token: { name: user.name, email: user.email, picture: user.image, sub: String(user.id) },
    user,
    account,
    isNewUser: false,
    trigger: "signIn",
  } as any);
  return { token: asJson(token) };
}

/** The website's Google sign-in, as next-auth runs it for an OAuth account. */
async function googleSignIn(email: string, name: string): Promise<Cookie | null> {
  const profile = { sub: "google-sub-" + email, email, name, email_verified: true };
  const user: Record<string, any> = { id: profile.sub, email, name, image: null };
  const account = {
    provider: "google",
    type: "oauth",
    providerAccountId: profile.sub,
    token_type: "Bearer",
  };
  const allowed = await callbacks.signIn({ user, account, profile } as any);
  if (allowed !== true) return null;
  const token = await callbacks.jwt({
    token: { name: user.name, email: user.email, picture: user.image, sub: String(user.id) },
    user,
    account,
    profile,
    isNewUser: false,
    trigger: "signIn",
  } as any);
  return { token: asJson(token) };
}

/**
 * Send this cookie with every following request: getServerSession decodes it,
 * runs the jwt callback (the cookie keeps what it returns) and answers with the
 * session callback's result.
 */
function useCookie(cookie: Cookie) {
  getServerSessionMock().mockImplementation(async () => {
    const token = await callbacks.jwt({ token: cookie.token } as any);
    cookie.token = asJson(token);
    const session = await callbacks.session({
      session: {
        user: { name: cookie.token.name, email: cookie.token.email, image: cookie.token.picture },
        expires: new Date(Date.now() + SESSION_MAX_AGE_MS).toISOString(),
      },
      token: cookie.token,
    } as any);
    return asJson(session);
  });
}

// ---------------------------------------------------------------- the API

const me = (auth: TestRequestOptions = {}) => call(meGET, makeRequest("/api/me", auth));
const myAppointments = (auth: TestRequestOptions = {}) =>
  call(appointmentsGET, makeRequest("/api/appointments", auth));
const allSubscriptions = (auth: TestRequestOptions = {}) =>
  call(subscriptionsGET, makeRequest("/api/subscriptions", auth));
const book = (auth: TestRequestOptions = {}) =>
  call(
    appointmentsPOST,
    makeRequest("/api/appointments", {
      method: "POST",
      body: { doctorId: SLOT.free.doctorId, slotId: SLOT.free.id, patientPhone: "9000000001" },
      ...auth,
    })
  );
const changePassword = (auth: TestRequestOptions, currentPassword: string, newPassword: string) =>
  call(
    passwordPOST,
    makeRequest("/api/auth/password", {
      method: "POST",
      body: { currentPassword, newPassword },
      ...auth,
    })
  );

async function freeSlotUntouched() {
  expect((await db.scheduleSlot.findUnique({ where: { id: SLOT.free.id } }))!.booked).toBe(false);
  expect(await db.appointment.findMany({ where: { slotId: SLOT.free.id } })).toEqual([]);
}

// ---------------------------------------------------------------- tests

describe("the reported bug: a website session from before a password change", () => {
  it("GET /api/me with the old web session after the app changed the password: 401 (it answered 200 as the patient)", async () => {
    oldStyleWebSession(PATIENT);
    const before = await me();
    expect(before).toMatchObject({ status: 200, body: { id: PATIENT.id } });

    const changed = await changePassword({ user: PATIENT }, PATIENT_PASSWORD, PATIENT_NEW_PASSWORD);
    expect(changed.status).toBe(200);
    expect((await userRow(PATIENT.id))!.tokenVersion).toBe(1);

    const after = await me();
    expect(after).toEqual({ status: 401, body: anError, text: expect.any(String) });
  });

  it("POST /api/appointments with the old web session after the change: 401, the slot stays free and no visit is made", async () => {
    oldStyleWebSession(PATIENT);
    expect((await changePassword({ user: PATIENT }, PATIENT_PASSWORD, PATIENT_NEW_PASSWORD)).status).toBe(200);

    const res = await book();

    expect(res).toMatchObject({ status: 401, body: anError });
    await freeSlotUntouched();
  });

  it("the mobile token from before the change is refused (401) and the token the change hands back works", async () => {
    const changed = await changePassword({ user: PATIENT }, PATIENT_PASSWORD, PATIENT_NEW_PASSWORD);
    expect(changed).toMatchObject({ status: 200, body: { token: expect.stringMatching(/\S/) } });

    expect((await me({ user: PATIENT })).status).toBe(401);
    expect(await me({ token: changed.body.token })).toMatchObject({ status: 200, body: { id: PATIENT.id } });
  });

  it("through the real sign-in: the website cookie works, the app changes the password, the same cookie gets 401; signing in again with the new password works", async () => {
    const cookie = await webSignIn(PATIENT.email, PATIENT_PASSWORD);
    expect(cookie).not.toBeNull();
    useCookie(cookie!);
    expect(await me()).toMatchObject({ status: 200, body: { id: PATIENT.id, role: "PATIENT" } });

    expect((await changePassword({ user: PATIENT }, PATIENT_PASSWORD, PATIENT_NEW_PASSWORD)).status).toBe(200);

    expect((await me()).status).toBe(401);
    expect((await book()).status).toBe(401);
    await freeSlotUntouched();

    expect(await webSignIn(PATIENT.email, PATIENT_PASSWORD)).toBeNull();
    const fresh = await webSignIn(PATIENT.email, PATIENT_NEW_PASSWORD);
    expect(fresh).not.toBeNull();
    useCookie(fresh!);
    expect(await me()).toMatchObject({ status: 200, body: { id: PATIENT.id } });
    const booked = await book();
    expect(booked).toMatchObject({ status: 201, body: { slotId: SLOT.free.id, patientUserId: PATIENT.id } });
  });

  it("the website's own password change ends that website session too (the user signs in again by design)", async () => {
    const cookie = await webSignIn(DR_SHIVAM.email, DOCTOR_PASSWORD);
    expect(cookie).not.toBeNull();
    useCookie(cookie!);

    const changed = await changePassword({}, DOCTOR_PASSWORD, "doctor-new-pass-2");
    expect(changed.status).toBe(200);

    expect((await me()).status).toBe(401);
  });
});

describe("a website session whose user row is gone", () => {
  it("a web session for an admin row that no longer exists: GET /api/subscriptions is 403 and shows no subscription", async () => {
    oldStyleWebSession({ id: "admin_removed", email: "removed.admin@example.com", name: "Removed Admin", role: "ADMIN" });

    const res = await allSubscriptions();

    expect(res).toEqual({ status: 403, body: anError, text: expect.any(String) });
    expect(res.text).not.toContain(OTHER_PATIENT.email);
  });

  it("signed in on the website, then the row is deleted: GET /api/appointments is 401 and POST /api/appointments is 401 with the slot still free", async () => {
    const cookie = await webSignIn(PATIENT.email, PATIENT_PASSWORD);
    expect(cookie).not.toBeNull();
    useCookie(cookie!);
    expect((await myAppointments()).status).toBe(200);

    await db.user.delete({ where: { id: PATIENT.id } });

    expect(await myAppointments()).toEqual({ status: 401, body: anError, text: expect.any(String) });
    expect((await book()).status).toBe(401);
    await freeSlotUntouched();
  });
});

describe("role and doctor link come from the row, not from the cookie", () => {
  it("a patient's row with a web cookie that says ADMIN: GET /api/subscriptions is 403", async () => {
    oldStyleWebSession({ ...PATIENT, role: "ADMIN" });

    const res = await allSubscriptions();

    expect(res).toEqual({ status: 403, body: anError, text: expect.any(String) });
    expect(res.text).not.toContain(OTHER_PATIENT.email);
  });

  it("the admin's own web session still lists every subscription (same route, the row says ADMIN)", async () => {
    oldStyleWebSession(ADMIN);

    const res = await allSubscriptions();

    expect(res.status).toBe(200);
    expect(res.body.map((s: Row) => s.id)).toEqual(["sub_other"]);
  });

  it("Dr. Shivam's row with a web cookie naming Dr. Akanksha's doctor link: GET /api/appointments lists Dr. Shivam's visits only", async () => {
    oldStyleWebSession({ ...DR_SHIVAM, doctorId: AKANKSHA.id });

    const res = await myAppointments();

    expect(res.status).toBe(200);
    expect(res.body.map((a: Row) => a.id)).toEqual([VISIT_SHIVAM]);
  });
});

describe("sessions that must keep working", () => {
  it("a web session from before this change (no version) for a row still at version 0: GET /api/me is 200 with the row's details", async () => {
    oldStyleWebSession(PATIENT);

    const res = await me();

    expect(res).toMatchObject({
      status: 200,
      body: { id: PATIENT.id, email: PATIENT.email, role: "PATIENT", doctorId: null },
    });
  });

  it.each<[string, number, number | "deleted", number]>([
    ["signed in at version 0, the row is still at 0: 200", 0, 0, 200],
    ["signed in at version 0, the row is now at 1: 401", 0, 1, 401],
    ["signed in at version 2, the row is still at 2: 200", 2, 2, 200],
    ["signed in at version 2, the row is now at 3: 401", 2, 3, 401],
    ["signed in at version 2, the row went back to 1: 401", 2, 1, 401],
    ["signed in at version 2, the row is gone: 401", 2, "deleted", 401],
  ])("website credentials sign-in, %s", async (_label, atSignIn, rowNow, expected) => {
    await db.user.update({ where: { id: PATIENT.id }, data: { tokenVersion: atSignIn } });
    const cookie = await webSignIn(PATIENT.email, PATIENT_PASSWORD);
    expect(cookie).not.toBeNull();
    if (rowNow === "deleted") {
      await db.user.delete({ where: { id: PATIENT.id } });
    } else {
      await db.user.update({ where: { id: PATIENT.id }, data: { tokenVersion: rowNow } });
    }
    useCookie(cookie!);

    const res = await myAppointments();

    expect(res.status).toBe(expected);
    if (expected === 200) expect(res.body).toEqual([]);
    else expect(res.body).toEqual(anError);
  });

  it("a Google sign-in on the website carries the version too: it works at the row's version 2 and stops at 3", async () => {
    await seedUser(GOOGLE_PATIENT, null, 2);
    const cookie = await googleSignIn(GOOGLE_PATIENT.email, GOOGLE_PATIENT.name);
    expect(cookie).not.toBeNull();
    useCookie(cookie!);

    expect(await me()).toMatchObject({ status: 200, body: { id: GOOGLE_PATIENT.id, role: "PATIENT" } });

    await db.user.update({ where: { id: GOOGLE_PATIENT.id }, data: { tokenVersion: 3 } });

    expect((await me()).status).toBe(401);
  });
});
