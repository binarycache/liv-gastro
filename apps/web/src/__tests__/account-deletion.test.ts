import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import bcrypt from "bcryptjs";
import { POST as mobileLoginPOST } from "@/app/api/auth/mobile/route";
import { POST as registerPOST } from "@/app/api/auth/register/route";
import { GET as meGET } from "@/app/api/me/route";
import {
  GET as appointmentsGET,
  POST as appointmentsPOST,
} from "@/app/api/appointments/route";
import { authOptions } from "@/lib/auth";
import { signMobileToken, type MobileUser } from "@/lib/mobile-auth";
import { db, resetFakeDb, type Row } from "./fake-db";
import {
  getServerSessionMock,
  makeRequest,
  mockServerSession,
  type TestRequestOptions,
} from "./helpers";

// Row s1.c2: a patient asks to delete their account. They are signed out
// everywhere at once, their upcoming visits and pending plan requests are
// cancelled, and 30 days later the daily purge erases the account unless they
// signed in again in between. Visit and plan records stay 365 days with no
// login attached, then go too.
//
// Every route is the real handler against the in-memory fake of the Prisma
// client; bcryptjs is the real library. The clock is Date faked with
// vi.setSystemTime, so the routes' "now" is the time each test sets. The two
// new routes are loaded by name, so before they exist every test that calls
// them fails on the missing module and nothing else.
vi.mock("@/lib/prisma", () => import("./fake-db"));

type Handler = (req: Request) => Promise<Response>;
type Result = { status: number; body: any; text: string };

const DELETE_ROUTE = "@/app/api/account/delete/route";
const PURGE_ROUTE = "@/app/api/cron/purge-accounts/route";

async function load(spec: string, name: "GET" | "POST"): Promise<Handler> {
  const mod = await import(/* @vite-ignore */ spec);
  if (typeof mod[name] !== "function") throw new Error(spec + " exports no " + name);
  return mod[name] as Handler;
}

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

// ---------------------------------------------------------------- clock

const DAY_MS = 24 * 60 * 60 * 1000;

function at(iso: string) {
  vi.setSystemTime(new Date(iso));
}

// Slot times are Lucknow clinic time (UTC+05:30). The request is made on
// Friday 1 March 2030 at 06:30 UTC (12:00 in Lucknow); the grace is 30 days.
const T0 = "2030-03-01T06:30:00.000Z";
const DUE = "2030-03-31T06:30:00.000Z";
/** One minute after the due date: the first purge that erases. */
const P1 = "2030-03-31T06:31:00.000Z";

/**
 * retainUntil falls on this calendar day. The reference names the day (visit
 * date or plan end date plus 365 days), not the hour, so any instant of that
 * day in Lucknow or in UTC is accepted.
 */
function expectOnDay(value: unknown, day: string, label: string) {
  expect(value, label + ": retainUntil is not a date").toBeInstanceOf(Date);
  const t = (value as Date).getTime();
  const utcMidnight = Date.parse(day + "T00:00:00.000Z");
  const lucknowMidnight = utcMidnight - (5 * 60 + 30) * 60 * 1000;
  expect(
    t >= lucknowMidnight && t < utcMidnight + DAY_MS,
    label + ": retainUntil " + new Date(t).toISOString() + " is not on " + day
  ).toBe(true);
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

// Test-only passwords for the in-memory fake; no real account uses them.
const PW = {
  patient: "patient-pass-1",
  other: "other-pass-1",
  third: "third-pass-1",
  doctor: "doctor-pass-1",
  admin: "admin-pass-1",
};

const PATIENT: MobileUser = {
  id: "user_patient",
  email: "patient@example.com",
  name: "Test Patient",
  role: "PATIENT",
  doctorId: null,
};
const PATIENT_PHONE = "9000000001";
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
const GOOGLE_PATIENT: MobileUser = {
  id: "user_google",
  email: "google.patient@example.com",
  name: "Google Patient",
  role: "PATIENT",
  doctorId: null,
};
const DR_SHIVAM: MobileUser = {
  id: "doctor_user_shivam",
  email: "shivam@example.com",
  name: "Dr. Shivam Bajpai",
  role: "DOCTOR",
  doctorId: SHIVAM.id,
};
const ADMIN: MobileUser = {
  id: "admin_1",
  email: "admin@example.com",
  name: "Clinic Admin",
  role: "ADMIN",
  doctorId: null,
};

type Slot = { id: string; doctorId: string; date: string; time: string };
const S = {
  /** 20 Feb 2030 10:00: well before the request. */
  past: { id: "slot_0220_1000", doctorId: SHIVAM.id, date: "2030-02-20", time: "10:00" },
  /** 1 Mar 2030 11:00 in Lucknow (05:30 UTC): started an hour before the request. */
  startedToday: { id: "slot_0301_1100", doctorId: SHIVAM.id, date: "2030-03-01", time: "11:00" },
  /** 1 Mar 2030 13:00 in Lucknow (07:30 UTC): an hour after the request. */
  laterToday: { id: "slot_0301_1300", doctorId: SHIVAM.id, date: "2030-03-01", time: "13:00" },
  upcoming: { id: "slot_0311_1800", doctorId: SHIVAM.id, date: "2030-03-11", time: "18:00" },
  paid: { id: "slot_0312_1800", doctorId: SHIVAM.id, date: "2030-03-12", time: "18:00" },
  cancelledEarlier: { id: "slot_0313_1800", doctorId: SHIVAM.id, date: "2030-03-13", time: "18:00" },
  others: { id: "slot_0311_1900", doctorId: SHIVAM.id, date: "2030-03-11", time: "19:00" },
  guest: { id: "slot_0110_1000", doctorId: SHIVAM.id, date: "2029-01-10", time: "10:00" },
  free: { id: "slot_0314_1800", doctorId: SHIVAM.id, date: "2030-03-14", time: "18:00" },
} satisfies Record<string, Slot>;

/** The patient's visits, then one of another patient and one booked without an account. */
const V = {
  past: "visit_past",
  startedToday: "visit_started_today",
  laterToday: "visit_later_today",
  upcoming: "visit_upcoming",
  paid: "visit_paid",
  cancelledEarlier: "visit_cancelled_earlier",
  others: "visit_other_patient",
  guest: "visit_guest",
};
const PATIENT_VISITS = [V.past, V.startedToday, V.laterToday, V.upcoming, V.paid, V.cancelledEarlier];
/** Visit date (slot date) plus 365 days, per visit. */
const VISIT_RETAIN_DAY: Record<string, string> = {
  [V.past]: "2031-02-20",
  [V.startedToday]: "2031-03-01",
  [V.laterToday]: "2031-03-01",
  [V.upcoming]: "2031-03-11",
  [V.paid]: "2031-03-12",
  [V.cancelledEarlier]: "2031-03-13",
};

const PLANS = [
  { id: "plan_liver", name: "Liver Care Plan", price: 4999 },
  { id: "plan_diabetes", name: "Diabetes Care Plan", price: 2999 },
  { id: "plan_basic", name: "Basic Care", price: 499 },
];
const P = {
  pending: "sub_pending",
  orderCreated: "sub_order_created",
  active: "sub_active",
  expired: "sub_expired",
  others: "sub_other_patient",
  guest: "sub_guest",
};
const PATIENT_PLANS = [P.pending, P.orderCreated, P.active, P.expired];
/** Plan end date plus 365 days, per plan row. */
const PLAN_RETAIN_DAY: Record<string, string> = {
  [P.pending]: "2032-02-25",
  [P.orderCreated]: "2032-02-26",
  [P.active]: "2031-06-01",
  [P.expired]: "2030-05-01",
};

async function seedUser(user: MobileUser, password: string | null, phone: string) {
  await db.user.create({
    data: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      doctorId: user.doctorId ?? null,
      phone,
      // Cost 4 keeps the seed fast; bcrypt.compare reads the cost from the hash.
      passwordHash: password === null ? null : bcrypt.hashSync(password, 4),
    },
  });
}

async function seedVisit(id: string, slot: Slot, user: MobileUser | null, extra: Row = {}) {
  await db.appointment.create({
    data: {
      id,
      doctorId: slot.doctorId,
      slotId: slot.id,
      patientUserId: user ? user.id : null,
      patientName: user ? user.name : "Walk-in Guest",
      patientEmail: user ? user.email : "guest@example.com",
      patientPhone: user ? PATIENT_PHONE : "9000000099",
      reason: "Follow-up",
      ...extra,
    },
  });
}

async function seedPlanRow(
  id: string,
  plan: (typeof PLANS)[number],
  user: MobileUser | null,
  extra: Row
) {
  await db.subscription.create({
    data: {
      id,
      planId: plan.id,
      planName: plan.name,
      patientUserId: user ? user.id : null,
      patientName: user ? user.name : "Walk-in Guest",
      patientEmail: user ? user.email : "guest@example.com",
      patientPhone: user ? PATIENT_PHONE : "9000000099",
      price: plan.price,
      amountPaise: plan.price * 100,
      ...extra,
    },
  });
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  at(T0);
  vi.stubEnv("CRON_SECRET", CRON_SECRET);
  resetFakeDb();
  await db.doctor.create({ data: SHIVAM });
  await seedUser(PATIENT, PW.patient, PATIENT_PHONE);
  await seedUser(OTHER_PATIENT, PW.other, "9000000002");
  await seedUser(THIRD_PATIENT, PW.third, "9000000003");
  await seedUser(GOOGLE_PATIENT, null, "9000000004");
  await seedUser(DR_SHIVAM, PW.doctor, "9000000010");
  await seedUser(ADMIN, PW.admin, "9000000011");

  for (const [slot, booked] of [
    [S.past, true],
    [S.startedToday, true],
    [S.laterToday, true],
    [S.upcoming, true],
    [S.paid, true],
    [S.cancelledEarlier, false],
    [S.others, true],
    [S.guest, true],
    [S.free, false],
  ] as const) {
    await db.scheduleSlot.create({ data: { ...slot, booked } });
  }
  await seedVisit(V.past, S.past, PATIENT, { status: "confirmed" });
  await seedVisit(V.startedToday, S.startedToday, PATIENT, { status: "confirmed" });
  await seedVisit(V.laterToday, S.laterToday, PATIENT, { status: "pending" });
  await seedVisit(V.upcoming, S.upcoming, PATIENT, { status: "pending" });
  await seedVisit(V.paid, S.paid, PATIENT, {
    status: "confirmed",
    mode: "video",
    paymentStatus: "paid",
    amountPaise: 60000,
    razorpayOrderId: "order_test_visit_1",
    razorpayPaymentId: "pay_test_visit_1",
  });
  await seedVisit(V.cancelledEarlier, S.cancelledEarlier, PATIENT, { status: "cancelled" });
  await seedVisit(V.others, S.others, OTHER_PATIENT, { status: "confirmed" });
  await seedVisit(V.guest, S.guest, null, { status: "confirmed" });

  for (const plan of PLANS) {
    await db.plan.create({
      data: {
        ...plan,
        description: plan.name + " for a year.",
        durationMonths: 12,
        features: ["Consults"],
        highlights: [],
      },
    });
  }
  const [liver, diabetes, basic] = PLANS;
  await seedPlanRow(P.pending, liver, PATIENT, {
    startDate: "2030-02-25",
    endDate: "2031-02-25",
    status: "pending",
    paymentStatus: "unpaid",
  });
  await seedPlanRow(P.orderCreated, diabetes, PATIENT, {
    startDate: "2030-02-26",
    endDate: "2031-02-26",
    status: "pending",
    paymentStatus: "created",
    razorpayOrderId: "order_test_plan_1",
  });
  await seedPlanRow(P.active, basic, PATIENT, {
    startDate: "2029-06-01",
    endDate: "2030-06-01",
    status: "active",
    paymentStatus: "paid",
    razorpayPaymentId: "pay_test_plan_1",
  });
  await seedPlanRow(P.expired, liver, PATIENT, {
    startDate: "2028-05-01",
    endDate: "2029-05-01",
    status: "expired",
    paymentStatus: "paid",
  });
  await seedPlanRow(P.others, liver, OTHER_PATIENT, {
    startDate: "2030-02-27",
    endDate: "2031-02-27",
    status: "pending",
    paymentStatus: "unpaid",
  });
  await seedPlanRow(P.guest, basic, null, {
    startDate: "2027-01-01",
    endDate: "2028-01-01",
    status: "expired",
    paymentStatus: "paid",
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

// ---------------------------------------------------------------- web session

/** What the session cookie holds: the jwt callback's token, encoded as JSON. */
type Cookie = { token: Record<string, any> };

const callbacks = authOptions.callbacks as Required<
  NonNullable<typeof authOptions.callbacks>
>;
const SESSION_MAX_AGE_MS = 30 * DAY_MS;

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

// Test-only value for the in-memory run; no real deployment uses it.
const CRON_SECRET = "purge-test-cron-secret-0123456789";
const CRON_AUTH = { authorization: "Bearer " + CRON_SECRET };

async function requestDeletion(body: unknown, auth: TestRequestOptions = {}): Promise<Result> {
  const handler = await load(DELETE_ROUTE, "POST");
  return call(handler, makeRequest("/api/account/delete", { method: "POST", body, ...auth }));
}

async function purge(headers: Record<string, string> = CRON_AUTH): Promise<Result> {
  const handler = await load(PURGE_ROUTE, "GET");
  return call(handler, makeRequest("/api/cron/purge-accounts", { headers }));
}

const me = (auth: TestRequestOptions = {}) => call(meGET, makeRequest("/api/me", auth));
const myAppointments = (auth: TestRequestOptions = {}) =>
  call(appointmentsGET, makeRequest("/api/appointments", auth));
const login = (email: string, password: string) =>
  call(mobileLoginPOST, makeRequest("/api/auth/mobile", { method: "POST", body: { email, password } }));
const register = (email: string) =>
  call(
    registerPOST,
    makeRequest("/api/auth/register", {
      method: "POST",
      body: { name: "New Person", email, password: "new-person-pass-1", phone: "9000000050" },
    })
  );
const book = (auth: TestRequestOptions, slot: Slot) =>
  call(
    appointmentsPOST,
    makeRequest("/api/appointments", {
      method: "POST",
      body: { doctorId: slot.doctorId, slotId: slot.id, patientPhone: "9000000002" },
      ...auth,
    })
  );

async function userRow(id: string): Promise<Row | null> {
  return db.user.findUnique({ where: { id } });
}

async function snapshot() {
  return {
    users: await db.user.findMany(),
    visits: await db.appointment.findMany(),
    slots: await db.scheduleSlot.findMany(),
    plans: await db.subscription.findMany(),
  };
}
type Snapshot = Awaited<ReturnType<typeof snapshot>>;

function byId(rows: Row[], id: string): Row {
  const row = rows.find((r) => r.id === id);
  if (!row) throw new Error("no row " + id);
  return row;
}

function ids(rows: Row[]): string[] {
  return rows.map((r) => r.id).sort();
}

/** The patient's own request from the app, with the right password. */
async function patientAsks(user: MobileUser = PATIENT, password: string = PW.patient) {
  const res = await requestDeletion({ password }, { user });
  expect(res, "the delete request").toMatchObject({ status: 200 });
  return res;
}

async function expectPending(id: string, requestedAt: string, dueAt: string) {
  expect(await userRow(id)).toMatchObject({
    deletionRequestedAt: new Date(requestedAt),
    deletionDueAt: new Date(dueAt),
  });
}

async function expectActive(id: string) {
  const row = await userRow(id);
  expect(row, "user " + id + " exists").not.toBeNull();
  expect(row!.deletionRequestedAt ?? null).toBeNull();
  expect(row!.deletionDueAt ?? null).toBeNull();
}

// ================================================================ the request

describe("POST /api/account/delete: a patient asks to delete their account", () => {
  it("the app's Bearer token with the right password: 200 with deletionDueAt 30 days on, the row is pending and the token version rose by one", async () => {
    const res = await requestDeletion({ password: PW.patient }, { user: PATIENT });

    expect(res).toMatchObject({ status: 200, body: { deletionDueAt: DUE } });
    expect(await userRow(PATIENT.id)).toMatchObject({
      deletionRequestedAt: new Date(T0),
      deletionDueAt: new Date(DUE),
      tokenVersion: 1,
    });
  });

  it("is signed out everywhere at once: the app's old token, a token of the new version, the website session from before, and a write route all refuse", async () => {
    const app = await login(PATIENT.email, PW.patient);
    expect(app.status).toBe(200);
    const webCookie = await webSignIn(PATIENT.email, PW.patient);
    expect(webCookie).not.toBeNull();

    expect((await requestDeletion({ password: PW.patient }, { token: app.body.token })).status).toBe(200);

    expect(await me({ token: app.body.token })).toEqual({ status: 401, body: anError, text: expect.any(String) });
    const currentVersion = (await userRow(PATIENT.id))!.tokenVersion as number;
    const newVersionToken = signMobileToken(PATIENT, 30, currentVersion);
    expect((await me({ token: newVersionToken })).status).toBe(401);
    useCookie(webCookie!);
    expect((await me()).status).toBe(401);
    getServerSessionMock().mockReset();
    mockServerSession({ user: { ...PATIENT } });
    expect((await me()).status).toBe(401);
    mockServerSession(null);

    const booked = await book({ token: newVersionToken }, S.free);
    expect(booked.status).toBe(401);
    expect(byId((await snapshot()).slots, S.free.id).booked).toBe(false);
  });

  it("from the website session with the right password: 200 with the same 30-day date, and that session is signed out", async () => {
    const cookie = await webSignIn(PATIENT.email, PW.patient);
    expect(cookie).not.toBeNull();
    useCookie(cookie!);

    const res = await requestDeletion({ password: PW.patient });

    expect(res).toMatchObject({ status: 200, body: { deletionDueAt: DUE } });
    await expectPending(PATIENT.id, T0, DUE);
    expect((await me()).status).toBe(401);
  });

  it("a Google-only account (no password) asks from the website without a password: 200", async () => {
    const cookie = await googleSignIn(GOOGLE_PATIENT.email, GOOGLE_PATIENT.name);
    expect(cookie).not.toBeNull();
    useCookie(cookie!);

    const res = await requestDeletion({});

    expect(res).toMatchObject({ status: 200, body: { deletionDueAt: DUE } });
    await expectPending(GOOGLE_PATIENT.id, T0, DUE);
  });

  it.each<[string, unknown]>([
    ["a wrong password", { password: "not-my-password" }],
    ["no password", {}],
    ["an empty password", { password: "" }],
    ["no body at all", undefined],
  ])("%s: 401, nothing changes and the patient stays signed in", async (_label, body) => {
    const before = await snapshot();

    const res = await requestDeletion(body, { user: PATIENT });

    expect(res).toMatchObject({ status: 401, body: anError });
    expect(await snapshot()).toEqual(before);
    expect((await me({ user: PATIENT })).status).toBe(200);
  });

  it.each<[string, MobileUser, string]>([
    ["Dr. Shivam (DOCTOR)", DR_SHIVAM, PW.doctor],
    ["the clinic admin (ADMIN)", ADMIN, PW.admin],
  ])("%s with the right password: 403 with a message, nothing changes", async (_label, user, password) => {
    const before = await snapshot();

    const res = await requestDeletion({ password }, { user });

    expect(res).toMatchObject({ status: 403, body: anError });
    expect(await snapshot()).toEqual(before);
    expect((await me({ user })).status).toBe(200);
  });

  it("not signed in: 401, nothing changes", async () => {
    const before = await snapshot();

    const res = await requestDeletion({ password: PW.patient });

    expect(res).toMatchObject({ status: 401, body: anError });
    expect(await snapshot()).toEqual(before);
  });

  it("cancels every upcoming visit through the cancel path: the slots are free, a paid visit keeps paid; past, started and other people's visits are untouched", async () => {
    const before = await snapshot();

    await patientAsks();

    const after = await snapshot();
    for (const id of [V.laterToday, V.upcoming, V.paid]) {
      expect(byId(after.visits, id), id).toEqual({ ...byId(before.visits, id), status: "cancelled" });
    }
    expect(byId(after.visits, V.paid)).toMatchObject({
      status: "cancelled",
      paymentStatus: "paid",
      amountPaise: 60000,
      razorpayPaymentId: "pay_test_visit_1",
    });
    for (const slot of [S.laterToday, S.upcoming, S.paid]) {
      expect(byId(after.slots, slot.id).booked, slot.id).toBe(false);
    }
    for (const id of [V.past, V.startedToday, V.cancelledEarlier, V.others, V.guest]) {
      expect(byId(after.visits, id), id).toEqual(byId(before.visits, id));
    }
    for (const slot of [S.past, S.startedToday, S.others, S.guest]) {
      expect(byId(after.slots, slot.id).booked, slot.id).toBe(true);
    }
    // The past visit keeps its login until the purge.
    expect(byId(after.visits, V.past).patientUserId).toBe(PATIENT.id);

    // A freed slot is bookable again by someone else.
    const rebooked = await book({ user: OTHER_PATIENT }, S.upcoming);
    expect(rebooked).toMatchObject({ status: 201, body: { slotId: S.upcoming.id, patientUserId: OTHER_PATIENT.id } });
  });

  it("cancels the plan requests that are not active and not paid; an active plan, a paid expired plan and another patient's request stay", async () => {
    const before = await snapshot();

    await patientAsks();

    const after = await snapshot();
    for (const id of [P.pending, P.orderCreated]) {
      expect(byId(after.plans, id), id).toEqual({ ...byId(before.plans, id), status: "cancelled" });
    }
    for (const id of [P.active, P.expired, P.others, P.guest]) {
      expect(byId(after.plans, id), id).toEqual(byId(before.plans, id));
    }
  });

  it("a second request while pending, two days later with a token of the current version: changes nothing (401, or 200 with the same date)", async () => {
    await patientAsks();
    const pending = await snapshot();
    at("2030-03-03T06:30:00.000Z");
    const version = (await userRow(PATIENT.id))!.tokenVersion as number;

    const second = await requestDeletion(
      { password: PW.patient },
      { token: signMobileToken(PATIENT, 30, version) }
    );

    expect([200, 401], "status " + second.status).toContain(second.status);
    if (second.status === 200) expect(second.body).toMatchObject({ deletionDueAt: DUE });
    expect(await snapshot()).toEqual(pending);
  });

  it("two requests sent together (a double tap): pending once, one due date, the token version rose by one only", async () => {
    const token = signMobileToken(PATIENT, 30, 0);

    const results = await Promise.all([
      requestDeletion({ password: PW.patient }, { token }),
      requestDeletion({ password: PW.patient }, { token }),
    ]);

    for (const r of results) {
      expect([200, 401], "status " + r.status + " " + r.text).toContain(r.status);
      if (r.status === 200) expect(r.body).toMatchObject({ deletionDueAt: DUE });
    }
    expect(results.map((r) => r.status)).toContain(200);
    expect(await userRow(PATIENT.id)).toMatchObject({
      deletionRequestedAt: new Date(T0),
      deletionDueAt: new Date(DUE),
      tokenVersion: 1,
    });
    const after = await snapshot();
    for (const slot of [S.laterToday, S.upcoming, S.paid]) {
      expect(byId(after.slots, slot.id).booked, slot.id).toBe(false);
    }
  });
});

// ================================================================ sign in again

describe("signing in again while pending keeps the account", () => {
  const TEN_DAYS_LATER = "2030-03-11T06:30:00.000Z";

  it("the app's sign-in with the right password: 200 with restored: true, both dates cleared, the new token works, and the purge after the old due date keeps the account", async () => {
    await patientAsks();
    at(TEN_DAYS_LATER);

    const res = await login(PATIENT.email, PW.patient);

    expect(res).toMatchObject({
      status: 200,
      body: { token: expect.stringMatching(/\S/), user: { id: PATIENT.id }, restored: true },
    });
    await expectActive(PATIENT.id);
    expect(await me({ token: res.body.token })).toMatchObject({ status: 200, body: { id: PATIENT.id } });
    // The sign-out of every older device still holds.
    expect((await me({ user: PATIENT })).status).toBe(401);

    at(P1);
    expect(await purge()).toEqual({
      status: 200,
      body: { erasedAccounts: 0, erasedVisits: 0, erasedPlans: 0 },
      text: expect.any(String),
    });
    await expectActive(PATIENT.id);
  });

  it("the app's sign-in with a wrong password: 401 with no restored, the account stays pending", async () => {
    await patientAsks();
    at(TEN_DAYS_LATER);

    const res = await login(PATIENT.email, "not-my-password");

    expect(res).toMatchObject({ status: 401, body: anError });
    expect(res.body.restored).toBeUndefined();
    await expectPending(PATIENT.id, T0, DUE);
  });

  it("an ordinary sign-in of an active account answers without restored: true", async () => {
    const res = await login(PATIENT.email, PW.patient);

    expect(res).toMatchObject({ status: 200, body: { user: { id: PATIENT.id } } });
    expect(res.body.restored === true).toBe(false);
  });

  it("the website's sign-in with the right password: both dates cleared and the new session works", async () => {
    await patientAsks();
    at(TEN_DAYS_LATER);

    const cookie = await webSignIn(PATIENT.email, PW.patient);

    expect(cookie).not.toBeNull();
    await expectActive(PATIENT.id);
    useCookie(cookie!);
    expect(await me()).toMatchObject({ status: 200, body: { id: PATIENT.id } });
  });

  it("the website's sign-in with a wrong password: refused, the account stays pending", async () => {
    await patientAsks();
    at(TEN_DAYS_LATER);

    expect(await webSignIn(PATIENT.email, "not-my-password")).toBeNull();

    await expectPending(PATIENT.id, T0, DUE);
  });

  it("Google sign-in on the website while pending: the account is kept and the new session works", async () => {
    const first = await googleSignIn(GOOGLE_PATIENT.email, GOOGLE_PATIENT.name);
    useCookie(first!);
    expect((await requestDeletion({})).status).toBe(200);
    await expectPending(GOOGLE_PATIENT.id, T0, DUE);
    at(TEN_DAYS_LATER);

    const again = await googleSignIn(GOOGLE_PATIENT.email, GOOGLE_PATIENT.name);

    expect(again).not.toBeNull();
    await expectActive(GOOGLE_PATIENT.id);
    useCookie(again!);
    expect(await me()).toMatchObject({ status: 200, body: { id: GOOGLE_PATIENT.id } });
  });
});

describe("POST /api/auth/register with the email of a pending account", () => {
  it("409 with the message to sign in to keep it; no second account is made", async () => {
    await patientAsks();
    const before = await snapshot();

    const res = await register(PATIENT.email);

    expect(res).toMatchObject({
      status: 409,
      body: { error: "An account with this email already exists. Sign in to use it." },
    });
    expect(await snapshot()).toEqual(before);
  });

  it("an active account's email keeps the usual 409 message", async () => {
    const res = await register(OTHER_PATIENT.email);

    expect(res).toMatchObject({ status: 409, body: anError });
    expect(res.body.error).not.toBe("This account is scheduled for deletion. Sign in to keep it.");
  });
});

// ================================================================ the purge

describe("GET /api/cron/purge-accounts: who may run it", () => {
  beforeEach(async () => {
    await patientAsks();
    at(P1);
  });

  it.each<[string, Record<string, string>]>([
    ["no Authorization header", {}],
    ["a wrong secret", { authorization: "Bearer wrong-secret" }],
    ["the secret with one character more", { authorization: "Bearer " + CRON_SECRET + "x" }],
    ["the secret without the Bearer word", { authorization: CRON_SECRET }],
  ])("%s: 401 and nothing is erased", async (_label, headers) => {
    const before = await snapshot();

    const res = await purge(headers);

    expect(res).toMatchObject({ status: 401 });
    expect(await snapshot()).toEqual(before);
  });

  it.each<[string, string | undefined, Record<string, string>]>([
    ["CRON_SECRET unset, header Bearer undefined", undefined, { authorization: "Bearer undefined" }],
    ["CRON_SECRET unset, header Bearer with nothing after it", undefined, { authorization: "Bearer " }],
    ["CRON_SECRET unset, no header", undefined, {}],
    ["CRON_SECRET empty, header Bearer with nothing after it", "", { authorization: "Bearer " }],
  ])("%s: 401 and nothing is erased", async (_label, secret, headers) => {
    vi.stubEnv("CRON_SECRET", secret);
    const before = await snapshot();

    const res = await purge(headers);

    expect(res).toMatchObject({ status: 401 });
    expect(await snapshot()).toEqual(before);
  });

  it("the right secret: 200 (the same setup erases the due account)", async () => {
    const res = await purge();

    expect(res).toMatchObject({ status: 200, body: { erasedAccounts: 1 } });
    expect(await userRow(PATIENT.id)).toBeNull();
  });
});

describe("GET /api/cron/purge-accounts: erasing due accounts and old records", () => {
  beforeEach(async () => {
    await patientAsks();
  });

  it("one millisecond before the due date: erases nothing and changes nothing", async () => {
    at(new Date(Date.parse(DUE) - 1).toISOString());
    const before = await snapshot();

    const res = await purge();

    expect(res).toEqual({
      status: 200,
      body: { erasedAccounts: 0, erasedVisits: 0, erasedPlans: 0 },
      text: expect.any(String),
    });
    expect(await snapshot()).toEqual(before);
  });

  it("at the due date exactly: the account is erased", async () => {
    at(DUE);

    const res = await purge();

    expect(res).toMatchObject({ status: 200, body: { erasedAccounts: 1 } });
    expect(await userRow(PATIENT.id)).toBeNull();
  });

  it("after the due date: the user row is gone; every visit and plan row stays with no login and retainUntil = visit date or plan end + 365 days; nothing else changes", async () => {
    at(P1);
    const before = await snapshot();

    const res = await purge();

    expect(res).toEqual({
      status: 200,
      body: { erasedAccounts: 1, erasedVisits: 0, erasedPlans: 0 },
      text: expect.any(String),
    });
    expect(await userRow(PATIENT.id)).toBeNull();
    expect(await db.user.findUnique({ where: { email: PATIENT.email } })).toBeNull();
    const after = await snapshot();
    expect(ids(after.users)).toEqual(ids(before.users.filter((u) => u.id !== PATIENT.id)));

    for (const id of PATIENT_VISITS) {
      const { retainUntil, ...rest } = byId(after.visits, id);
      const { retainUntil: _was, ...was } = byId(before.visits, id);
      void _was;
      expect(rest, id).toEqual({ ...was, patientUserId: null });
      expectOnDay(retainUntil, VISIT_RETAIN_DAY[id], id);
    }
    for (const id of PATIENT_PLANS) {
      const { retainUntil, ...rest } = byId(after.plans, id);
      const { retainUntil: _was, ...was } = byId(before.plans, id);
      void _was;
      expect(rest, id).toEqual({ ...was, patientUserId: null });
      expectOnDay(retainUntil, PLAN_RETAIN_DAY[id], id);
    }
    for (const id of [V.others, V.guest]) {
      expect(byId(after.visits, id), id).toEqual(byId(before.visits, id));
    }
    for (const id of [P.others, P.guest]) {
      expect(byId(after.plans, id), id).toEqual(byId(before.plans, id));
    }
    expect(after.slots).toEqual(before.slots);

    // The erased patient can no longer sign in.
    expect((await login(PATIENT.email, PW.patient)).status).toBe(401);
  });

  it("records go 365 days after the visit date or plan end; rows without retainUntil (a booking without an account, another patient's) are never deleted", async () => {
    at(P1);
    expect((await purge()).body).toEqual({ erasedAccounts: 1, erasedVisits: 0, erasedPlans: 0 });

    // 22 Feb 2031: the 20 Feb 2030 visit and the plan that ended 1 May 2029 are past their year.
    at("2031-02-22T00:00:00.000Z");
    expect((await purge()).body).toEqual({ erasedAccounts: 0, erasedVisits: 1, erasedPlans: 1 });
    let now = await snapshot();
    expect(ids(now.visits)).toEqual(
      [V.startedToday, V.laterToday, V.upcoming, V.paid, V.cancelledEarlier, V.others, V.guest].sort()
    );
    expect(ids(now.plans)).toEqual([P.pending, P.orderCreated, P.active, P.others, P.guest].sort());

    // 14 Mar 2031: every visit of March 2030 is past its year.
    at("2031-03-14T12:00:00.000Z");
    expect((await purge()).body).toEqual({ erasedAccounts: 0, erasedVisits: 5, erasedPlans: 0 });
    now = await snapshot();
    expect(ids(now.visits)).toEqual([V.others, V.guest].sort());

    // 1 Mar 2032: the plans that ended in June 2030 and February 2031 are past their year.
    at("2032-03-01T00:00:00.000Z");
    expect((await purge()).body).toEqual({ erasedAccounts: 0, erasedVisits: 0, erasedPlans: 3 });
    now = await snapshot();
    expect(ids(now.plans)).toEqual([P.others, P.guest].sort());

    // Years later the guest booking and the other patient's rows are still there.
    at("2035-01-01T00:00:00.000Z");
    expect((await purge()).body).toEqual({ erasedAccounts: 0, erasedVisits: 0, erasedPlans: 0 });
    now = await snapshot();
    expect(ids(now.visits)).toEqual([V.others, V.guest].sort());
    expect(ids(now.plans)).toEqual([P.others, P.guest].sort());
    expect(byId(now.visits, V.guest)).toMatchObject({ patientUserId: null, patientName: "Walk-in Guest" });
  });

  it.each<[string, string]>([
    ["right after the due date", P1],
    ["a year on, when records are due", "2031-03-14T12:00:00.000Z"],
  ])("running it twice in a row %s: the second run erases nothing and changes nothing", async (_label, when) => {
    at(P1);
    await purge();
    at(when);
    const first = await purge();
    expect(first.status).toBe(200);
    const afterFirst = await snapshot();

    const second = await purge();

    expect(second).toEqual({
      status: 200,
      body: { erasedAccounts: 0, erasedVisits: 0, erasedPlans: 0 },
      text: expect.any(String),
    });
    expect(await snapshot()).toEqual(afterFirst);
  });

  it("answers counts only and logs no patient detail", async () => {
    at(P1);
    const lines: string[] = [];
    const spies = (["log", "info", "warn", "error", "debug"] as const).map((m) =>
      vi.spyOn(console, m).mockImplementation((...args: unknown[]) => {
        lines.push(args.map((a) => (typeof a === "string" ? a : JSON.stringify(a))).join(" "));
      })
    );
    let res: Result;
    try {
      res = await purge();
    } finally {
      for (const s of spies) s.mockRestore();
    }

    expect(res.status).toBe(200);
    expect(Object.keys(res.body).sort()).toEqual(["erasedAccounts", "erasedPlans", "erasedVisits"]);
    for (const v of Object.values(res.body)) expect(Number.isInteger(v)).toBe(true);
    const printed = lines.join("\n");
    for (const detail of [PATIENT.email, PATIENT.name, PATIENT_PHONE]) {
      expect(res.text.includes(detail), "the response names " + detail).toBe(false);
      expect(printed.includes(detail), "a log line names " + detail).toBe(false);
    }
  });

  it("several due accounts are each erased; an account asked for later and not yet due is kept", async () => {
    await patientAsks(OTHER_PATIENT, PW.other);
    at("2030-03-11T06:30:00.000Z");
    await patientAsks(THIRD_PATIENT, PW.third);
    at(P1);

    const res = await purge();

    expect(res.body).toEqual({ erasedAccounts: 2, erasedVisits: 0, erasedPlans: 0 });
    expect(await userRow(PATIENT.id)).toBeNull();
    expect(await userRow(OTHER_PATIENT.id)).toBeNull();
    await expectPending(THIRD_PATIENT.id, "2030-03-11T06:30:00.000Z", "2030-04-10T06:30:00.000Z");
  });

  it("never erases a doctor or the admin, even with a past due date written straight into the database", async () => {
    for (const user of [DR_SHIVAM, ADMIN]) {
      await db.user.update({
        where: { id: user.id },
        data: {
          deletionRequestedAt: new Date("2030-01-01T00:00:00.000Z"),
          deletionDueAt: new Date("2030-01-31T00:00:00.000Z"),
        },
      });
    }
    at(P1);

    const res = await purge();

    expect(res.body).toEqual({ erasedAccounts: 1, erasedVisits: 0, erasedPlans: 0 });
    expect(await userRow(DR_SHIVAM.id)).toMatchObject({ role: "DOCTOR", doctorId: SHIVAM.id });
    expect(await userRow(ADMIN.id)).toMatchObject({ role: "ADMIN" });
    expect(await userRow(PATIENT.id)).toBeNull();
  });

  it("after the erasure the email can register again, and the new account has none of the old visits", async () => {
    at(P1);
    await purge();

    const res = await register(PATIENT.email);

    expect(res).toMatchObject({ status: 201, body: { email: PATIENT.email, role: "PATIENT" } });
    expect(res.body.id).not.toBe(PATIENT.id);
    const app = await login(PATIENT.email, "new-person-pass-1");
    expect(await myAppointments({ token: app.body.token })).toEqual({ status: 200, body: [], text: "[]" });
  });
});

// ================================================================ the schedule

describe("apps/web/vercel.json", () => {
  it("runs the purge once a day: one cron, path /api/cron/purge-accounts", () => {
    const path = fileURLToPath(new URL("../../vercel.json", import.meta.url));
    const config = JSON.parse(readFileSync(path, "utf8"));

    expect(config.crons).toHaveLength(1);
    expect(config.crons[0].path).toBe("/api/cron/purge-accounts");
    expect(config.crons[0].schedule).toMatch(/^([0-5]?\d) ([01]?\d|2[0-3]) \* \* \*$/);
  });
});
