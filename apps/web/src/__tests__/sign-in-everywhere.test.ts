import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import bcrypt from "bcryptjs";
import NextAuth, { getServerSession } from "next-auth";
import { encode } from "next-auth/jwt";
import { NextRequest } from "next/server";
import { POST as adminRegisterPOST } from "@/app/api/admin/register/route";
import { POST as doctorsPOST } from "@/app/api/doctors/route";
import {
  DELETE as doctorDELETE,
  PUT as doctorPUT,
} from "@/app/api/doctors/[id]/route";
import { POST as createOrderPOST } from "@/app/api/payments/create-order/route";
import { POST as appointmentsPOST } from "@/app/api/appointments/route";
import { POST as accountDeletePOST } from "@/app/api/account/delete/route";
import { GET as purgeGET } from "@/app/api/cron/purge-accounts/route";
import { POST as mobileLoginPOST } from "@/app/api/auth/mobile/route";
import { POST as registerPOST } from "@/app/api/auth/register/route";
import { POST as subscriptionsPOST } from "@/app/api/subscriptions/route";
import { GET as meGET } from "@/app/api/me/route";
import AdminDashboardPage from "@/app/admin/page";
import AdminLayout from "@/app/admin/layout";
import AppointmentsPage from "@/app/(main)/appointments/page";
import SubscriptionsPage from "@/app/(main)/subscriptions/page";
import AdminNav from "@/components/AdminNav";
import SubscribeForm from "@/components/SubscribeForm";
import { authOptions } from "@/lib/auth";
import { middleware } from "@/middleware";
import * as mobileAuth from "@/lib/mobile-auth";
import { signMobileToken, type MobileUser } from "@/lib/mobile-auth";
import { store } from "@/lib/store";
import { db, prisma as fakePrisma, resetFakeDb, type Row } from "./fake-db";
import {
  getServerSessionMock,
  makeRequest,
  mockServerSession,
  type TestRequestOptions,
} from "./helpers";

// Row s1.c3 (bug): every page and API route asks the one sign-in check, so a
// website session from before a password change, of an erased account, or of
// an account waiting for deletion is signed out everywhere. Plus the security
// findings taken into this row: F4 (Google sign-in links only a verified
// email, never to staff), F5 (no unchecked token reader), F8 (no live visit
// survives a delete request), F9 (a sign-in that races the erase is refused),
// F10 (one register answer for an existing email) and F13 (an erase that left
// a visit or plan linked fails and rolls back).
//
// Every route and page is the real code against the in-memory fake of the
// Prisma client; bcryptjs is the real library; only the Razorpay SDK client is
// faked (nothing reaches the network). A website session runs through the real
// next-auth callbacks of authOptions (credentials authorize, signIn, jwt at
// sign-in, then jwt and session on every request), or is faked the way the
// older suites do it (mockServerSession with no token version).
//
// Pages are server components called in-process, the way Next calls them: the
// page or layout function is awaited and the element tree it returns is read
// as text; redirect() is the NEXT_REDIRECT error Next itself catches.
vi.mock("@/lib/prisma", () => import("./fake-db"));

const razorpay = vi.hoisted(() => ({ ordersCreate: vi.fn() }));
vi.mock("@/lib/razorpay", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/razorpay")>();
  return {
    ...actual,
    getRazorpayClient: () => ({ orders: { create: razorpay.ordersCreate } }),
  };
});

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

// ---------------------------------------------------------------- clock

const DAY_MS = 24 * 60 * 60 * 1000;

function at(iso: string) {
  vi.setSystemTime(new Date(iso));
}

// Slot times are Lucknow clinic time (UTC+05:30). Now is Friday 1 March 2030,
// 06:30 UTC (12:00 in Lucknow). A delete request made now is due 30 days on.
const T0 = "2030-03-01T06:30:00.000Z";
const DUE = "2030-03-31T06:30:00.000Z";
/** One minute after the due date: the first purge that erases. */
const P1 = "2030-03-31T06:31:00.000Z";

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
/** A doctor with no slots and no visits, so the admin can delete the record. */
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
/** Dr. Shivam's fee of 600 rupees in paise. */
const FEE_PAISE = 60000;

// Test-only passwords for the in-memory fake; no real account uses them.
const PW = {
  patient: "patient-pass-1",
  other: "other-pass-1",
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
const OTHER_PATIENT: MobileUser = {
  id: "user_other",
  email: "other@example.com",
  name: "Other Patient",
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
  /** 11 Mar 2030 18:00, free. */
  free: { id: "slot_0311_1800", doctorId: SHIVAM.id, date: "2030-03-11", time: "18:00" },
  /** 12 Mar 2030 18:00, the patient's pending visit. */
  mine: { id: "slot_0312_1800", doctorId: SHIVAM.id, date: "2030-03-12", time: "18:00" },
  /** 11 Mar 2030 19:00, the other patient's visit. */
  others: { id: "slot_0311_1900", doctorId: SHIVAM.id, date: "2030-03-11", time: "19:00" },
} satisfies Record<string, Slot>;

const V = { mine: "visit_mine", others: "visit_other_patient" };
const MY_REASON = "Liver follow-up";
const PLAN = { id: "plan_liver", name: "Liver Care Plan", price: 4999 };
const MY_PLAN = "sub_mine";

async function seedUser(user: MobileUser, password: string, phone: string) {
  await db.user.create({
    data: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      doctorId: user.doctorId ?? null,
      phone,
      // Cost 4 keeps the seed fast; bcrypt.compare reads the cost from the hash.
      passwordHash: bcrypt.hashSync(password, 4),
    },
  });
}

async function seedSlot(slot: Slot, booked: boolean) {
  await db.scheduleSlot.create({ data: { ...slot, booked } });
}

async function seedVisit(id: string, slot: Slot, user: MobileUser, extra: Row = {}) {
  await db.appointment.create({
    data: {
      id,
      doctorId: slot.doctorId,
      slotId: slot.id,
      patientUserId: user.id,
      patientName: user.name,
      patientEmail: user.email,
      patientPhone: "9000000001",
      reason: MY_REASON,
      ...extra,
    },
  });
}

// Test-only value for the in-memory run; no real deployment uses it.
const CRON_SECRET = "purge-test-cron-secret-0123456789";

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  at(T0);
  vi.stubEnv("CRON_SECRET", CRON_SECRET);
  resetFakeDb();
  razorpay.ordersCreate.mockReset();
  razorpay.ordersCreate.mockImplementation(async (args: { amount: number; currency: string }) => ({
    id: "order_test_1",
    amount: args.amount,
    currency: args.currency,
  }));

  await db.doctor.create({ data: SHIVAM });
  await db.doctor.create({ data: AKANKSHA });
  await seedUser(PATIENT, PW.patient, "9000000001");
  await seedUser(OTHER_PATIENT, PW.other, "9000000002");
  await seedUser(DR_SHIVAM, PW.doctor, "9000000010");
  await seedUser(ADMIN, PW.admin, "9000000011");
  await seedSlot(S.free, false);
  await seedSlot(S.mine, true);
  await seedSlot(S.others, true);
  await seedVisit(V.mine, S.mine, PATIENT, { status: "pending" });
  await seedVisit(V.others, S.others, OTHER_PATIENT, { status: "confirmed", reason: "Diabetes review" });
  await db.plan.create({
    data: {
      ...PLAN,
      description: "A year of liver follow-up.",
      durationMonths: 12,
      features: ["4 consults"],
      highlights: [],
    },
  });
  await db.subscription.create({
    data: {
      id: MY_PLAN,
      planId: PLAN.id,
      planName: PLAN.name,
      patientUserId: PATIENT.id,
      patientName: PATIENT.name,
      patientEmail: PATIENT.email,
      patientPhone: "9000000001",
      price: PLAN.price,
      amountPaise: PLAN.price * 100,
      startDate: "2030-02-25",
      endDate: "2031-02-25",
      status: "pending",
      paymentStatus: "unpaid",
    },
  });
});

afterEach(() => {
  vi.restoreAllMocks();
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

/**
 * The website's Google sign-in, as next-auth runs it for an OAuth account.
 * emailVerified is Google's email_verified claim; "omit" leaves the claim out.
 * Null when the sign-in is refused (the signIn callback answers anything but true).
 */
async function googleSignIn(
  email: string,
  name: string,
  emailVerified: boolean | "omit" = true
): Promise<Cookie | null> {
  const profile: Record<string, unknown> = { sub: "google-sub-" + email, email, name };
  if (emailVerified !== "omit") profile.email_verified = emailVerified;
  const user: Record<string, any> = {
    id: profile.sub,
    email,
    name,
    image: "https://example.com/google-avatar.png",
  };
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
function presentCookie(cookie: Cookie) {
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

/** A website session the way the older suites fake it: no token version. */
function oldStyleCookie(user: MobileUser) {
  mockServerSession({
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      doctorId: user.doctorId ?? null,
    },
  });
}

/** Where the account is by the time the old cookie is sent again. */
type Change = "stale" | "erased" | "pending";

const CHANGES: Array<[string, Change]> = [
  ["after a password change (the row's token version rose)", "stale"],
  ["after the account was erased (the row is gone)", "erased"],
  ["while the account waits for deletion", "pending"],
];

/** The purge's end state for one account: its visits and plans lose the login, then the row goes. */
async function eraseRow(id: string) {
  await db.appointment.updateMany({ where: { patientUserId: id }, data: { patientUserId: null } });
  await db.subscription.updateMany({ where: { patientUserId: id }, data: { patientUserId: null } });
  await db.user.delete({ where: { id } });
}

async function change(id: string, what: Change) {
  if (what === "stale") {
    await db.user.update({ where: { id }, data: { tokenVersion: { increment: 1 } } });
  } else if (what === "erased") {
    await eraseRow(id);
  } else {
    // Both dates written straight into the row; the token version is untouched,
    // so only the pending state can refuse the cookie.
    await db.user.update({
      where: { id },
      data: {
        deletionRequestedAt: new Date("2030-02-27T06:30:00.000Z"),
        deletionDueAt: new Date("2030-03-29T06:30:00.000Z"),
      },
    });
  }
}

/** Sign in on the website with the real callbacks, keep the cookie, then change the account. */
async function signInThen(user: MobileUser, password: string, what: Change | "valid") {
  const cookie = await webSignIn(user.email, password);
  expect(cookie, "the website sign-in of " + user.email).not.toBeNull();
  presentCookie(cookie!);
  if (what !== "valid") await change(user.id, what);
}

// ---------------------------------------------------------------- the world

async function snapshot() {
  return {
    users: await db.user.findMany(),
    doctors: await db.doctor.findMany(),
    visits: await db.appointment.findMany(),
    slots: await db.scheduleSlot.findMany(),
    plans: await db.subscription.findMany(),
  };
}

async function userRow(id: string): Promise<Row | null> {
  return db.user.findUnique({ where: { id } });
}

async function visitRow(id: string): Promise<Row> {
  const row = await db.appointment.findUnique({ where: { id } });
  if (!row) throw new Error("no visit " + id);
  return row;
}

async function slotRow(id: string): Promise<Row> {
  const row = await db.scheduleSlot.findUnique({ where: { id } });
  if (!row) throw new Error("no slot " + id);
  return row;
}

// ---------------------------------------------------------------- the API

const me = (auth: TestRequestOptions = {}) => call(meGET, makeRequest("/api/me", auth));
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
const requestDeletion = (user: MobileUser, password: string) =>
  call(
    accountDeletePOST,
    makeRequest("/api/account/delete", { method: "POST", body: { password }, user })
  );
const purge = () =>
  call(
    purgeGET,
    makeRequest("/api/cron/purge-accounts", { headers: { authorization: "Bearer " + CRON_SECRET } })
  );
const book = (user: MobileUser, slot: Slot) =>
  call(
    appointmentsPOST,
    makeRequest("/api/appointments", {
      method: "POST",
      body: { doctorId: slot.doctorId, slotId: slot.id, patientPhone: "9000000001" },
      user,
    })
  );

/** The patient asks to delete the account from the app, with the right password. */
async function patientAsks() {
  const res = await requestDeletion(PATIENT, PW.patient);
  expect(res, "the delete request").toMatchObject({ status: 200, body: { deletionDueAt: DUE } });
}

// ================================================================ API routes

type RouteCase = {
  name: string;
  /** Who may use it, and that person's password for the website sign-in. */
  who: MobileUser;
  password: string;
  /** What the route answers today with no session at all. */
  refused: 401 | 403;
  send: () => Promise<Result>;
  /** The answer and effect of a valid session, as today. */
  expectWorked: (res: Result) => Promise<void>;
};

const NEW_ADMIN = { name: "New Admin", email: "new.admin@example.com", password: "new-admin-pass-1", role: "ADMIN" };
const NEW_DOCTOR = { name: "Dr. Neha Verma", specialty: "Gastroenterologist", fee: 700 };

const ROUTES: RouteCase[] = [
  {
    name: "POST /api/admin/register (admin only)",
    who: ADMIN,
    password: PW.admin,
    refused: 403,
    send: () =>
      call(adminRegisterPOST, makeRequest("/api/admin/register", { method: "POST", body: NEW_ADMIN })),
    expectWorked: async (res) => {
      expect(res).toMatchObject({ status: 201, body: { email: NEW_ADMIN.email, role: "ADMIN" } });
      expect(await db.user.findUnique({ where: { email: NEW_ADMIN.email } })).toMatchObject({
        role: "ADMIN",
        name: NEW_ADMIN.name,
      });
    },
  },
  {
    name: "POST /api/doctors (admin only)",
    who: ADMIN,
    password: PW.admin,
    refused: 403,
    send: () => call(doctorsPOST, makeRequest("/api/doctors", { method: "POST", body: NEW_DOCTOR })),
    expectWorked: async (res) => {
      expect(res).toMatchObject({ status: 201, body: { name: NEW_DOCTOR.name, fee: 700 } });
      expect((await db.doctor.findMany()).map((d) => d.name).sort()).toEqual(
        [AKANKSHA.name, NEW_DOCTOR.name, SHIVAM.name].sort()
      );
    },
  },
  {
    name: "PUT /api/doctors/[id] (admin only)",
    who: ADMIN,
    password: PW.admin,
    refused: 403,
    send: () =>
      call(
        (req: Request) => doctorPUT(req, { params: { id: SHIVAM.id } }),
        makeRequest("/api/doctors/" + SHIVAM.id, { method: "PUT", body: { fee: 750 } })
      ),
    expectWorked: async (res) => {
      expect(res).toMatchObject({ status: 200, body: { id: SHIVAM.id, fee: 750 } });
      expect(await db.doctor.findUnique({ where: { id: SHIVAM.id } })).toMatchObject({ fee: 750 });
    },
  },
  {
    name: "DELETE /api/doctors/[id] (admin only)",
    who: ADMIN,
    password: PW.admin,
    refused: 403,
    send: () =>
      call(
        (req: Request) => doctorDELETE(req, { params: { id: AKANKSHA.id } }),
        makeRequest("/api/doctors/" + AKANKSHA.id, { method: "DELETE" })
      ),
    expectWorked: async (res) => {
      expect(res).toEqual({ status: 200, body: { success: true }, text: expect.any(String) });
      expect(await db.doctor.findUnique({ where: { id: AKANKSHA.id } })).toBeNull();
    },
  },
  {
    name: "POST /api/payments/create-order (the visit's patient)",
    who: PATIENT,
    password: PW.patient,
    refused: 401,
    send: () =>
      call(
        createOrderPOST,
        makeRequest("/api/payments/create-order", { method: "POST", body: { appointmentId: V.mine } })
      ),
    expectWorked: async (res) => {
      expect(res).toMatchObject({
        status: 200,
        body: {
          orderId: "order_test_1",
          amount: FEE_PAISE,
          currency: "INR",
          appointmentId: V.mine,
          doctorName: SHIVAM.name,
        },
      });
      expect(razorpay.ordersCreate).toHaveBeenCalledTimes(1);
      expect(razorpay.ordersCreate.mock.calls[0][0]).toMatchObject({ amount: FEE_PAISE, currency: "INR" });
      expect(await visitRow(V.mine)).toMatchObject({
        status: "pending",
        paymentStatus: "created",
        amountPaise: FEE_PAISE,
        razorpayOrderId: "order_test_1",
      });
    },
  },
];

describe.each(ROUTES)("$name", (route) => {
  it("with no session at all: refused (today's answer stays)", async () => {
    const before = await snapshot();

    const res = await route.send();

    expect(res).toMatchObject({ status: route.refused, body: anError });
    expect(await snapshot()).toEqual(before);
    expect(razorpay.ordersCreate).not.toHaveBeenCalled();
  });

  it.each(CHANGES)("the website cookie from before, sent %s: refused like no session, nothing changes", async (_label, what) => {
    await signInThen(route.who, route.password, what);
    const before = await snapshot();

    const res = await route.send();

    expect(res).toMatchObject({ status: route.refused, body: anError });
    expect(await snapshot()).toEqual(before);
    expect(razorpay.ordersCreate).not.toHaveBeenCalled();
  });

  it("an old-style cookie (no token version) after the row's version rose to 1: refused, nothing changes", async () => {
    await db.user.update({ where: { id: route.who.id }, data: { tokenVersion: 1 } });
    oldStyleCookie(route.who);
    const before = await snapshot();

    const res = await route.send();

    expect(res).toMatchObject({ status: route.refused, body: anError });
    expect(await snapshot()).toEqual(before);
    expect(razorpay.ordersCreate).not.toHaveBeenCalled();
  });

  it("a valid website session: works as today", async () => {
    await signInThen(route.who, route.password, "valid");

    await route.expectWorked(await route.send());
  });

  it("a valid old-style cookie (no version, row at version 0): works as today", async () => {
    oldStyleCookie(route.who);

    await route.expectWorked(await route.send());
  });
});

describe("POST /api/payments/create-order for a visit an erased account left behind", () => {
  it("the erased patient's cookie cannot order a payment for the visit that lost its login (401, no order)", async () => {
    await signInThen(PATIENT, PW.patient, "erased");
    expect((await visitRow(V.mine)).patientUserId).toBeNull();

    const res = await ROUTES[4].send();

    expect(res).toMatchObject({ status: 401, body: anError });
    expect(razorpay.ordersCreate).not.toHaveBeenCalled();
    expect(await visitRow(V.mine)).toMatchObject({ paymentStatus: "unpaid", razorpayOrderId: null });
  });
});

// ================================================================ the session itself

describe("the website session (NextAuth session callback): no user once the row says so", () => {
  it.each(CHANGES)("getServerSession %s: the session has no user and names nobody", async (_label, what) => {
    await signInThen(PATIENT, PW.patient, what);

    const session = (await getServerSession(authOptions)) as Record<string, any> | null;

    expect(session?.user ?? null).toBeNull();
    const text = JSON.stringify(session ?? {});
    expect(text).not.toContain(PATIENT.email);
    expect(text).not.toContain(PATIENT.id);
  });

  it("a valid cookie still gives the user, with the row's role and doctor link", async () => {
    await signInThen(DR_SHIVAM, PW.doctor, "valid");

    const session = (await getServerSession(authOptions)) as Record<string, any> | null;

    expect(session?.user).toMatchObject({ id: DR_SHIVAM.id, role: "DOCTOR", doctorId: SHIVAM.id });
  });

  it("role and doctor link come from the row: the admin moves Dr. Shivam's login to Dr. Akanksha's record", async () => {
    await signInThen(DR_SHIVAM, PW.doctor, "valid");
    await db.user.update({ where: { id: DR_SHIVAM.id }, data: { doctorId: AKANKSHA.id } });

    const session = (await getServerSession(authOptions)) as Record<string, any> | null;

    expect(session?.user).toMatchObject({ id: DR_SHIVAM.id, role: "DOCTOR", doctorId: AKANKSHA.id });
  });

  it("role comes from the row: an admin whose row became a patient gets role PATIENT", async () => {
    await signInThen(ADMIN, PW.admin, "valid");
    await db.user.update({ where: { id: ADMIN.id }, data: { role: "PATIENT" } });

    const session = (await getServerSession(authOptions)) as Record<string, any> | null;

    expect(session?.user).toMatchObject({ id: ADMIN.id, role: "PATIENT" });
  });
});

// ================================================================ pages

type Rendered = { redirect: string } | { text: string; tree: unknown };

/** Every string and number a React element tree would print, in order. */
function textOf(node: unknown): string {
  if (node === null || node === undefined || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join(" ");
  if (typeof node === "object" && "props" in (node as object)) {
    return textOf((node as { props?: { children?: unknown } }).props?.children);
  }
  return "";
}

/** The elements of this component type in a tree (not rendered further). */
function elementsOf(node: unknown, type: unknown): Array<{ props: Record<string, any> }> {
  if (node === null || node === undefined || typeof node !== "object") return [];
  if (Array.isArray(node)) return node.flatMap((n) => elementsOf(n, type));
  const el = node as { type?: unknown; props?: Record<string, any> };
  if (!el.props) return [];
  const here = el.type === type ? [el as { props: Record<string, any> }] : [];
  return [...here, ...elementsOf(el.props.children, type)];
}

/** Call a server page or layout the way Next does; a redirect() is reported as its URL. */
async function render(page: () => unknown): Promise<Rendered> {
  try {
    const tree = await page();
    return { text: textOf(tree), tree };
  } catch (err) {
    const digest = (err as { digest?: unknown } | null)?.digest;
    if (typeof digest === "string" && digest.startsWith("NEXT_REDIRECT;")) {
      return { redirect: digest.split(";")[2] };
    }
    throw err;
  }
}

function rendered(outcome: Rendered): string {
  if ("redirect" in outcome) throw new Error("expected the page, got a redirect to " + outcome.redirect);
  return outcome.text;
}

/** A redirect away, or output that shows none of these. */
function expectShowsNone(outcome: Rendered, secrets: string[]) {
  if ("redirect" in outcome) {
    expect(outcome.redirect).toMatch(/^\//);
    return;
  }
  for (const s of secrets) expect(outcome.text, "the page shows " + s).not.toContain(s);
}

const dashboard = () => render(() => AdminDashboardPage());
const PAGE_BODY = "the admin page body";
const adminLayout = () => render(() => AdminLayout({ children: PAGE_BODY }));
const appointmentsPage = () => render(() => AppointmentsPage());
const subscriptionsPage = () => render(() => SubscriptionsPage());

/** What the admin dashboard shows the clinic: patients' names on recent visits. */
const CLINIC_DATA = ["Recent Appointments", PATIENT.name, OTHER_PATIENT.name];

describe("admin/page.tsx (the dashboard): a server-side role check on the page itself", () => {
  it("a valid admin website session: the dashboard with recent visits, as today", async () => {
    await signInThen(ADMIN, PW.admin, "valid");

    const text = rendered(await dashboard());

    for (const s of CLINIC_DATA) expect(text).toContain(s);
  });

  it("a valid doctor website session: the dashboard, as today (the admin area lets doctors in)", async () => {
    await signInThen(DR_SHIVAM, PW.doctor, "valid");

    const text = rendered(await dashboard());

    for (const s of CLINIC_DATA) expect(text).toContain(s);
  });

  it.each(CHANGES)("the admin's cookie from before, sent %s: no clinic data", async (_label, what) => {
    await signInThen(ADMIN, PW.admin, what);

    expectShowsNone(await dashboard(), CLINIC_DATA);
  });

  it("a valid patient website session: no clinic data (middleware is only a first filter)", async () => {
    await signInThen(PATIENT, PW.patient, "valid");

    expectShowsNone(await dashboard(), CLINIC_DATA);
  });

  it("no session at all: no clinic data", async () => {
    expectShowsNone(await dashboard(), CLINIC_DATA);
  });

  it("a patient's row with an old-style cookie that says ADMIN: no clinic data (role from the row)", async () => {
    oldStyleCookie({ ...PATIENT, role: "ADMIN" });

    expectShowsNone(await dashboard(), CLINIC_DATA);
  });
});

describe("admin/layout.tsx", () => {
  it("a valid admin website session: the header names the admin and the nav is the admin's, as today", async () => {
    await signInThen(ADMIN, PW.admin, "valid");

    const outcome = await adminLayout();

    expect(rendered(outcome)).toContain("Clinic Admin \u00b7 ADMIN");
    expect(rendered(outcome)).toContain(PAGE_BODY);
    expect(elementsOf((outcome as { tree: unknown }).tree, AdminNav).map((e) => e.props.role)).toEqual(["ADMIN"]);
  });

  it.each(CHANGES)("the admin's cookie from before, sent %s: the header does not name the admin", async (_label, what) => {
    await signInThen(ADMIN, PW.admin, what);

    expectShowsNone(await adminLayout(), [ADMIN.name, ADMIN.email]);
  });

  it("a doctor's row with an old-style cookie that says ADMIN: the header and nav say DOCTOR (role from the row)", async () => {
    oldStyleCookie({ ...DR_SHIVAM, role: "ADMIN" });

    const outcome = await adminLayout();

    expect(rendered(outcome)).toContain("Dr. Shivam Bajpai \u00b7 DOCTOR");
    expect(elementsOf((outcome as { tree: unknown }).tree, AdminNav).map((e) => e.props.role)).toEqual(["DOCTOR"]);
  });
});

describe("(main)/appointments/page.tsx", () => {
  const TO_LOGIN = { redirect: "/login?callbackUrl=/appointments" };

  it("no session at all: sent to the sign-in page (today's answer)", async () => {
    expect(await appointmentsPage()).toEqual(TO_LOGIN);
  });

  it("a valid patient website session: the patient's visit with the doctor and reason, as today", async () => {
    await signInThen(PATIENT, PW.patient, "valid");

    const text = rendered(await appointmentsPage());

    expect(text).toContain(SHIVAM.name);
    expect(text).toContain(MY_REASON);
    expect(text).toContain("pending");
  });

  it.each(CHANGES)("the patient's cookie from before, sent %s: sent to the sign-in page like no session", async (_label, what) => {
    await signInThen(PATIENT, PW.patient, what);

    expect(await appointmentsPage()).toEqual(TO_LOGIN);
  });
});

describe("(main)/subscriptions/page.tsx", () => {
  /** The public part every visitor sees: the plans to choose from. */
  function expectPlansOffered(outcome: Rendered) {
    const text = rendered(outcome);
    expect(text).toContain("Health plans");
    const forms = elementsOf((outcome as { tree: unknown }).tree, SubscribeForm);
    expect(forms.map((f) => (f.props.plans as Row[]).map((p) => p.id))).toEqual([[PLAN.id]]);
  }

  it("no session at all: the plans, and no 'My subscriptions' (today's answer)", async () => {
    const outcome = await subscriptionsPage();

    expectPlansOffered(outcome);
    expect(rendered(outcome)).not.toContain("My subscriptions");
  });

  it("a valid patient website session: the plans and the patient's own plan request, as today", async () => {
    await signInThen(PATIENT, PW.patient, "valid");

    const outcome = await subscriptionsPage();

    expectPlansOffered(outcome);
    const text = rendered(outcome);
    expect(text).toContain("My subscriptions");
    expect(text).toContain(PLAN.name);
    expect(text).toContain(PATIENT.email);
  });

  it.each(CHANGES)("the patient's cookie from before, sent %s: the plans only, like no session", async (_label, what) => {
    await signInThen(PATIENT, PW.patient, what);

    const outcome = await subscriptionsPage();

    expectPlansOffered(outcome);
    const text = rendered(outcome);
    expect(text).not.toContain("My subscriptions");
    expect(text).not.toContain(PATIENT.email);
    expect(text).not.toContain(PATIENT.name);
  });
});

describe("the done check: no page or route under src/app reads getServerSession itself", () => {
  it("only the NextAuth route mentions getServerSession", () => {
    const appDir = fileURLToPath(new URL("../app", import.meta.url));
    const files = (readdirSync(appDir, { recursive: true }) as string[])
      .map((f) => String(f).split("\\").join("/"))
      .filter((f) => /\.(ts|tsx)$/.test(f));
    expect(files).toContain("api/auth/[...nextauth]/route.ts");

    const readers = files.filter(
      (f) =>
        f !== "api/auth/[...nextauth]/route.ts" &&
        readFileSync(appDir + "/" + f, "utf8").includes("getServerSession")
    );

    expect(readers).toEqual([]);
  });
});

// ================================================================ middleware

describe("middleware.ts: /login and /register always render; /admin and /appointments keep the first filter", () => {
  // The middleware runs on the Edge and reads only the cookie, never the user
  // row, so it cannot tell a cookie the server now refuses (password changed,
  // account erased or waiting for deletion) from a valid one. Sending such a
  // person away from /login would leave them no way to sign in again, so the
  // sign-in and register pages are never redirected.
  const ORIGIN = "http://localhost:3000";
  const SESSION_COOKIE = "next-auth.session-token";

  beforeEach(() => {
    // Plain http: next-auth uses the cookie name without the __Secure- prefix.
    vi.stubEnv("NEXTAUTH_URL", ORIGIN);
  });

  /** The cookie the website set at sign-in, encoded the way next-auth writes it; then the account changes. */
  async function sessionCookieOf(user: MobileUser, password: string, what: Change | "valid") {
    const cookie = await webSignIn(user.email, password);
    expect(cookie, "the website sign-in of " + user.email).not.toBeNull();
    if (what !== "valid") await change(user.id, what);
    return encode({ token: cookie!.token, secret: process.env.NEXTAUTH_SECRET as string });
  }

  /** Call the middleware as Next does for this path and cookie: "render", or where it redirects. */
  async function through(path: string, jwt?: string): Promise<string> {
    const headers = new Headers();
    if (jwt) headers.set("cookie", SESSION_COOKIE + "=" + jwt);
    const res = await middleware(new NextRequest(new URL(path, ORIGIN), { headers }));
    if (!res) return "render";
    const location = res.headers.get("location");
    if (location) return "redirect " + location;
    const rewrite = res.headers.get("x-middleware-rewrite");
    if (rewrite) return "rewrite " + rewrite;
    return res.status === 200 ? "render" : "status " + res.status;
  }

  it.each(CHANGES)("a patient's cookie the server now refuses (%s): /login and /register render", async (_label, what) => {
    const jwt = await sessionCookieOf(PATIENT, PW.patient, what);

    expect(await through("/login", jwt)).toBe("render");
    expect(await through("/register", jwt)).toBe("render");
  });

  it("the admin's cookie from before a password change: /login and /register render (no redirect to /admin)", async () => {
    const jwt = await sessionCookieOf(ADMIN, PW.admin, "stale");

    expect(await through("/login", jwt)).toBe("render");
    expect(await through("/register", jwt)).toBe("render");
  });

  it("no cookie: /login and /register render, as today", async () => {
    expect(await through("/login")).toBe("render");
    expect(await through("/register")).toBe("render");
  });

  it("a patient waiting for deletion reaches /login with the old cookie and signing in there keeps the account", async () => {
    const cookie = await webSignIn(PATIENT.email, PW.patient);
    expect(cookie).not.toBeNull();
    const jwt = await encode({ token: cookie!.token, secret: process.env.NEXTAUTH_SECRET as string });
    await patientAsks();

    expect(await through("/login", jwt)).toBe("render");
    expect(await webSignIn(PATIENT.email, PW.patient)).not.toBeNull();
    expect(await userRow(PATIENT.id)).toMatchObject({ deletionRequestedAt: null, deletionDueAt: null });
  });

  it.each<[string, string, [MobileUser, string] | null, string]>([
    ["/admin with no cookie: to sign-in", "/admin", null, "redirect " + ORIGIN + "/login?callbackUrl=%2Fadmin"],
    ["/admin/doctors with a patient's cookie: to the home page", "/admin/doctors", [PATIENT, PW.patient], "redirect " + ORIGIN + "/"],
    ["/admin with the admin's cookie: through", "/admin", [ADMIN, PW.admin], "render"],
    ["/admin/schedules with a doctor's cookie: through", "/admin/schedules", [DR_SHIVAM, PW.doctor], "render"],
    ["/appointments with no cookie: to sign-in", "/appointments", null, "redirect " + ORIGIN + "/login?callbackUrl=%2Fappointments"],
    ["/appointments with a patient's cookie: through", "/appointments", [PATIENT, PW.patient], "render"],
  ])("first filter, as today: %s", async (_label, path, who, expected) => {
    const jwt = who ? await sessionCookieOf(who[0], who[1], "valid") : undefined;

    expect(await through(path, jwt)).toBe(expected);
  });

  it("/admin with the admin's cookie from before a password change: the middleware lets it through (it cannot read the row); the page refuses it", async () => {
    const jwt = await sessionCookieOf(ADMIN, PW.admin, "stale");

    expect(await through("/admin", jwt)).toBe("render");
  });
});

// ================================================================ F4: Google sign-in

describe("F4: Google sign-in links to an existing row only for a verified email, never to staff", () => {
  it.each<[string, boolean | "omit"]>([
    ["email_verified false", false],
    ["no email_verified claim", "omit"],
  ])("%s with the email of an existing patient: refused, the row is unchanged, the password still signs in", async (_label, verified) => {
    const before = await snapshot();

    const cookie = await googleSignIn(PATIENT.email, "Someone Else", verified);

    expect(cookie).toBeNull();
    expect(await snapshot()).toEqual(before);
    expect(await webSignIn(PATIENT.email, PW.patient)).not.toBeNull();
  });

  it("email_verified false with the email of an account waiting for deletion: refused, the account stays pending", async () => {
    await patientAsks();
    const pending = await userRow(PATIENT.id);

    const cookie = await googleSignIn(PATIENT.email, "Someone Else", false);

    expect(cookie).toBeNull();
    expect(await userRow(PATIENT.id)).toEqual(pending);
    expect(pending).toMatchObject({ deletionRequestedAt: new Date(T0), deletionDueAt: new Date(DUE) });
  });

  it.each<[string, MobileUser]>([
    ["Dr. Shivam (DOCTOR)", DR_SHIVAM],
    ["the clinic admin (ADMIN)", ADMIN],
  ])("a verified Google email equal to %s: refused, the row is unchanged", async (_label, user) => {
    const before = await snapshot();

    const cookie = await googleSignIn(user.email, user.name, true);

    expect(cookie).toBeNull();
    expect(await snapshot()).toEqual(before);
  });

  it("F14: a verified Google email of a patient row that has a password: refused (no cookie), the row is unchanged, the password still signs in", async () => {
    const before = await snapshot();

    const cookie = await googleSignIn(PATIENT.email, PATIENT.name, true);

    expect(cookie).toBeNull();
    expect(await snapshot()).toEqual(before);
    expect(await webSignIn(PATIENT.email, PW.patient)).not.toBeNull();
  });

  it("F14: a verified Google email of a Google-made patient row (no password): linked as today, the session is that patient", async () => {
    await db.user.create({
      data: { id: "user_google", email: "google.patient@example.com", name: "Google Patient", role: "PATIENT", passwordHash: null },
    });

    const cookie = await googleSignIn("google.patient@example.com", "Google Patient", true);

    expect(cookie).not.toBeNull();
    presentCookie(cookie!);
    expect(await me()).toMatchObject({ status: 200, body: { id: "user_google", role: "PATIENT" } });
  });

  it("F14: someone registers an email with a password, then its owner signs in with Google (verified): refused, the registered row keeps its token version and data", async () => {
    const email = "victim@example.com";
    expect(await register(email)).toMatchObject({ status: 201, body: { email } });
    const registered = await db.user.findUnique({ where: { email } });
    const before = await snapshot();

    const cookie = await googleSignIn(email, "Real Owner", true);

    expect(cookie).toBeNull();
    expect(await snapshot()).toEqual(before);
    expect(await db.user.findUnique({ where: { email } })).toMatchObject({
      tokenVersion: registered!.tokenVersion,
      passwordHash: registered!.passwordHash,
      name: "New Person",
      image: null,
    });
    expect(await login(email, "new-person-pass-1")).toMatchObject({ status: 200, body: { user: { id: registered!.id } } });
  });

  it("a verified Google email with no account: a new patient is created as today", async () => {
    const email = "new.google@example.com";

    const cookie = await googleSignIn(email, "New Google Patient", true);

    expect(cookie).not.toBeNull();
    const row = await db.user.findUnique({ where: { email } });
    expect(row).toMatchObject({ email, name: "New Google Patient", role: "PATIENT", passwordHash: null });
    presentCookie(cookie!);
    expect(await me()).toMatchObject({ status: 200, body: { id: row!.id, role: "PATIENT" } });
  });
});

// ================================================================ F5

describe("F5: no unchecked token reader", () => {
  it("verifyMobileToken is gone, or it refuses a token from before a password change and of a pending account", async () => {
    const verify = (mobileAuth as unknown as Record<string, unknown>).verifyMobileToken;
    if (verify === undefined) return;
    expect(typeof verify).toBe("function");
    const check = (token: string) => (verify as (t: string) => unknown)(token);

    const fresh = signMobileToken(PATIENT, 30, 0);
    expect(await check(fresh)).toMatchObject({ id: PATIENT.id });

    await db.user.update({ where: { id: PATIENT.id }, data: { tokenVersion: 1 } });
    expect(await check(fresh)).toBeNull();

    const current = signMobileToken(PATIENT, 30, 1);
    expect(await check(current)).toMatchObject({ id: PATIENT.id });
    await change(PATIENT.id, "pending");
    expect(await check(current)).toBeNull();
  });
});

// ================================================================ F8

describe("F8: no visit stays live after a delete request", () => {
  it("a booking whose sign-in check passed just before the delete request landed: refused, the slot stays free", async () => {
    // The booking reads the user row (active), then the patient's delete
    // request commits on another device, then the booking goes on to book.
    const findUnique = db.user.findUnique;
    let armed = true;
    let deletion: Result | null = null;
    vi.spyOn(db.user, "findUnique").mockImplementation(((args: Row) => {
      if (!armed || args?.where?.id !== PATIENT.id) return findUnique(args);
      armed = false;
      return (async () => {
        const row = await findUnique(args);
        deletion = await requestDeletion(PATIENT, PW.patient);
        return row;
      })();
    }) as never);

    const res = await book(PATIENT, S.free);

    expect(deletion, "the delete request ran during the booking").toMatchObject({ status: 200 });
    expect([401, 403, 409], "status " + res.status + " " + res.text).toContain(res.status);
    expect(res.body).toEqual(anError);
    expect((await slotRow(S.free.id)).booked).toBe(false);
    expect(await db.appointment.findMany({ where: { slotId: S.free.id } })).toEqual([]);
    expect(await userRow(PATIENT.id)).toMatchObject({ deletionRequestedAt: new Date(T0) });
  });

  it("the same booking with no delete request in between still books (201)", async () => {
    const res = await book(PATIENT, S.free);

    expect(res).toMatchObject({ status: 201, body: { slotId: S.free.id, patientUserId: PATIENT.id } });
    expect((await slotRow(S.free.id)).booked).toBe(true);
  });

  it("the request's sweep: a cancel refused because the visit moved to another slot is tried again, so the moved visit is cancelled and both slots are free", async () => {
    // The clinic moves the visit from 12 Mar to 11 Mar 18:00 at the moment the
    // sweep cancels it: the sweep's first cancel is refused (the visit no
    // longer holds the slot it read), while the visit is still live and ahead.
    const cancelWithin = store.cancelAppointmentWithin;
    let moved = false;
    vi.spyOn(store, "cancelAppointmentWithin").mockImplementation((async (tx: unknown, id: string) => {
      if (moved || id !== V.mine) return cancelWithin(tx as never, id);
      moved = true;
      const move = await store.rescheduleAppointment(V.mine, S.free.id);
      expect(move.ok, "the clinic's move").toBe(true);
      return { ok: false, reason: "conflict", message: "This appointment can no longer be cancelled." };
    }) as never);

    await patientAsks();

    expect(moved, "the sweep tried to cancel the visit").toBe(true);
    expect(await visitRow(V.mine)).toMatchObject({ slotId: S.free.id, status: "cancelled" });
    expect((await slotRow(S.free.id)).booked).toBe(false);
    expect((await slotRow(S.mine.id)).booked).toBe(false);
  });

  it("the purge cancels a visit still live and ahead before it erases the account; a live visit already past is left as it is", async () => {
    await patientAsks();
    // Two visits that slipped in after the request (written straight into the
    // database): one on 5 Apr 2030, ahead of the purge on 31 Mar, and one on
    // 20 Mar 2030, already past by then.
    const ahead = { id: "slot_0405_1800", doctorId: SHIVAM.id, date: "2030-04-05", time: "18:00" };
    const behind = { id: "slot_0320_1800", doctorId: SHIVAM.id, date: "2030-03-20", time: "18:00" };
    await seedSlot(ahead, true);
    await seedSlot(behind, true);
    await seedVisit("visit_late_ahead", ahead, PATIENT, {
      status: "confirmed",
      paymentStatus: "paid",
      amountPaise: FEE_PAISE,
      razorpayPaymentId: "pay_test_late_1",
    });
    await seedVisit("visit_late_behind", behind, PATIENT, { status: "confirmed" });
    at(P1);

    const res = await purge();

    expect(res).toMatchObject({ status: 200, body: { erasedAccounts: 1 } });
    expect(await userRow(PATIENT.id)).toBeNull();
    expect(await visitRow("visit_late_ahead")).toMatchObject({
      status: "cancelled",
      patientUserId: null,
      paymentStatus: "paid",
      razorpayPaymentId: "pay_test_late_1",
    });
    expect((await slotRow(ahead.id)).booked).toBe(false);
    expect(await visitRow("visit_late_behind")).toMatchObject({ status: "confirmed", patientUserId: null });
    expect((await slotRow(behind.id)).booked).toBe(true);
  });
});

// ================================================================ F15

describe("F15: no plan request stays open for an account waiting for deletion", () => {
  const PLAN_2 = { id: "plan_diabetes", name: "Diabetes Care Plan", price: 2999 };
  const requestPlan = (auth: TestRequestOptions) =>
    call(
      subscriptionsPOST,
      makeRequest("/api/subscriptions", {
        method: "POST",
        body: { planId: PLAN_2.id, patientPhone: "9000000001" },
        ...auth,
      })
    );

  beforeEach(async () => {
    await db.plan.create({
      data: { ...PLAN_2, description: "A year of diabetes care.", durationMonths: 12, features: ["Consults"], highlights: [] },
    });
  });

  it("a plan request whose sign-in check passed just before the delete request landed: refused, no plan row is made", async () => {
    // The request reads the user row (active), then the patient's delete
    // request commits on another device, then the request goes on to record the plan.
    const findUnique = db.user.findUnique;
    let armed = true;
    let deletion: Result | null = null;
    vi.spyOn(db.user, "findUnique").mockImplementation(((args: Row) => {
      if (!armed || args?.where?.id !== PATIENT.id) return findUnique(args);
      armed = false;
      return (async () => {
        const row = await findUnique(args);
        deletion = await requestDeletion(PATIENT, PW.patient);
        return row;
      })();
    }) as never);

    const res = await requestPlan({ user: PATIENT });

    expect(deletion, "the delete request ran during the plan request").toMatchObject({ status: 200 });
    expect([401, 403, 409], "status " + res.status + " " + res.text).toContain(res.status);
    expect(res.body).toEqual(anError);
    expect(await db.subscription.findMany({ where: { planId: PLAN_2.id } })).toEqual([]);
    expect(await userRow(PATIENT.id)).toMatchObject({ deletionRequestedAt: new Date(T0) });
  });

  it("a plan request with a token of the current version while the account is pending: refused, no plan row is made", async () => {
    await patientAsks();
    const version = (await userRow(PATIENT.id))!.tokenVersion as number;

    const res = await requestPlan({ token: signMobileToken(PATIENT, 30, version) });

    expect([401, 403, 409], "status " + res.status + " " + res.text).toContain(res.status);
    expect(res.body).toEqual(anError);
    expect(await db.subscription.findMany({ where: { planId: PLAN_2.id } })).toEqual([]);
  });

  it("the same plan request with no delete request in between is recorded (201, pending and unpaid)", async () => {
    const res = await requestPlan({ user: PATIENT });

    expect(res).toMatchObject({
      status: 201,
      body: { planId: PLAN_2.id, patientUserId: PATIENT.id, status: "pending", paymentStatus: "unpaid" },
    });
  });

  it("the purge cancels a plan request still pending and unpaid before it detaches it; an active paid plan keeps its status", async () => {
    await patientAsks();
    // Two plan rows that slipped in after the request (written straight into the database).
    for (const [id, extra] of [
      ["sub_late_pending", { status: "pending", paymentStatus: "unpaid", startDate: "2030-03-20", endDate: "2031-03-20" }],
      ["sub_late_active", { status: "active", paymentStatus: "paid", startDate: "2030-03-02", endDate: "2031-03-02", razorpayPaymentId: "pay_test_late_plan" }],
    ] as const) {
      await db.subscription.create({
        data: {
          id,
          planId: PLAN_2.id,
          planName: PLAN_2.name,
          patientUserId: PATIENT.id,
          patientName: PATIENT.name,
          patientEmail: PATIENT.email,
          patientPhone: "9000000001",
          price: PLAN_2.price,
          amountPaise: PLAN_2.price * 100,
          ...extra,
        },
      });
    }
    at(P1);

    const res = await purge();

    expect(res).toMatchObject({ status: 200, body: { erasedAccounts: 1 } });
    expect(await userRow(PATIENT.id)).toBeNull();
    expect(await db.subscription.findUnique({ where: { id: "sub_late_pending" } })).toMatchObject({
      status: "cancelled",
      paymentStatus: "unpaid",
      patientUserId: null,
      retainUntil: expect.any(Date),
    });
    expect(await db.subscription.findUnique({ where: { id: "sub_late_active" } })).toMatchObject({
      status: "active",
      paymentStatus: "paid",
      patientUserId: null,
      retainUntil: expect.any(Date),
    });
  });
});

// ================================================================ F16

describe("F16: a database error while reading the session's user gives an empty session and keeps the cookie", () => {
  // GET /api/auth/session through next-auth's own handler. The project's App
  // Router route (NextAuth(authOptions) in [...nextauth]/route.ts) reads the
  // request through next/headers, which needs Next's request scope, so the
  // same NextAuth function is called in its Pages API form, NextAuth(req, res,
  // authOptions): the same session route and the same Set-Cookie headers.
  const ORIGIN = "http://localhost:3000";
  const SESSION_COOKIE = "next-auth.session-token";
  const MARKER = "db-down-marker-5d1c";

  beforeEach(() => {
    vi.stubEnv("NEXTAUTH_URL", ORIGIN);
  });

  type SetCookie = { name: string; value: string; attrs: Record<string, string> };

  function parseSetCookie(line: string): SetCookie {
    const [pair, ...rest] = line.split(";").map((s) => s.trim());
    const eq = pair.indexOf("=");
    const attrs: Record<string, string> = {};
    for (const a of rest) {
      const i = a.indexOf("=");
      attrs[(i < 0 ? a : a.slice(0, i)).toLowerCase()] = i < 0 ? "" : a.slice(i + 1);
    }
    return { name: pair.slice(0, eq), value: decodeURIComponent(pair.slice(eq + 1)), attrs };
  }

  async function sessionRoute(jwt: string) {
    const headers = new Map<string, unknown>();
    const out: { status: number; body: unknown } = { status: 0, body: undefined };
    const res = {
      status(code: number) { out.status = code; return res; },
      setHeader(key: string, value: unknown) { headers.set(key.toLowerCase(), value); return res; },
      getHeader(key: string) { return headers.get(key.toLowerCase()); },
      send(body: unknown) { out.body = body; return res; },
      json(body: unknown) { out.body = body; return res; },
      end() { return res; },
    };
    const req = {
      method: "GET",
      query: { nextauth: ["session"] },
      cookies: { [SESSION_COOKIE]: jwt },
      headers: { host: "localhost:3000", cookie: SESSION_COOKIE + "=" + jwt },
      body: undefined,
    };
    // NextAuth as the default export, whichever way the CommonJS module is interop-loaded.
    const nextAuth = ((NextAuth as unknown as { default?: unknown }).default ?? NextAuth) as (
      req: unknown,
      res: unknown,
      options: unknown
    ) => Promise<unknown>;
    await nextAuth(req, res, { ...authOptions });
    const raw = headers.get("set-cookie");
    const lines = raw === undefined ? [] : Array.isArray(raw) ? (raw as string[]) : [String(raw)];
    const sessionCookies = lines.map(parseSetCookie).filter((c) => c.name.startsWith(SESSION_COOKIE));
    return { status: out.status, body: out.body, sessionCookies };
  }

  /** A Set-Cookie that ends the session: empty value, Max-Age 0 or an Expires already past. */
  function clears(c: SetCookie) {
    const expires = c.attrs["expires"] ? Date.parse(c.attrs["expires"]) : null;
    return c.value === "" || c.attrs["max-age"] === "0" || (expires !== null && expires <= Date.now());
  }

  async function signedInCookie() {
    const cookie = await webSignIn(PATIENT.email, PW.patient);
    expect(cookie).not.toBeNull();
    return encode({ token: cookie!.token, secret: process.env.NEXTAUTH_SECRET as string });
  }

  it("the user read throws: 200 with an empty session, no Set-Cookie that clears the session, and no patient detail or error text in the logs", async () => {
    const jwt = await signedInCookie();
    vi.spyOn(db.user, "findUnique").mockImplementation((() =>
      Promise.reject(new Error("database unreachable " + MARKER))) as never);
    const lines: string[] = [];
    for (const m of ["log", "info", "warn", "error", "debug"] as const) {
      vi.spyOn(console, m).mockImplementation((...args: unknown[]) => {
        lines.push(args.map((a) => (a instanceof Error ? a.message + " " + a.stack : typeof a === "string" ? a : JSON.stringify(a))).join(" "));
      });
    }

    const res = await sessionRoute(jwt);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({});
    expect(res.sessionCookies.filter(clears), "a Set-Cookie that clears the session").toEqual([]);
    const printed = lines.join("\n");
    for (const detail of [PATIENT.email, PATIENT.id, MARKER]) {
      expect(printed.includes(detail), "a log line names " + detail).toBe(false);
    }
  });

  it("the read works: the session names the patient and the cookie is renewed, as today", async () => {
    const jwt = await signedInCookie();

    const res = await sessionRoute(jwt);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ user: { id: PATIENT.id, role: "PATIENT", email: PATIENT.email } });
    expect(res.sessionCookies.length).toBeGreaterThan(0);
    expect(res.sessionCookies.filter(clears)).toEqual([]);
  });
});

// ================================================================ F9

describe("F9: a sign-in that races the erase is refused like an unknown account", () => {
  /** Run the purge while bcrypt checks the password: after the row was read, before the restore. */
  function purgeDuringPasswordCheck() {
    const compare = bcrypt.compare;
    const state = { purged: null as Result | null };
    vi.spyOn(bcrypt, "compare").mockImplementation((async (password: string, hash: string) => {
      const ok = await (compare as (p: string, h: string) => Promise<boolean>).call(bcrypt, password, hash);
      if (state.purged === null) state.purged = await purge();
      return ok;
    }) as never);
    return state;
  }

  beforeEach(async () => {
    await patientAsks();
    at(P1);
  });

  it("the app's sign-in (POST /api/auth/mobile): 401 'Invalid email or password.' with no token", async () => {
    const state = purgeDuringPasswordCheck();

    const res = await login(PATIENT.email, PW.patient);

    expect(state.purged, "the purge ran during the sign-in").toMatchObject({ status: 200, body: { erasedAccounts: 1 } });
    expect(res).toEqual({
      status: 401,
      body: { error: "Invalid email or password." },
      text: expect.any(String),
    });
    expect(await userRow(PATIENT.id)).toBeNull();
    expect(await db.user.findUnique({ where: { email: PATIENT.email } })).toBeNull();
  });

  it("an unknown email gets that same answer (today's rule)", async () => {
    expect(await login("nobody@example.com", PW.patient)).toEqual({
      status: 401,
      body: { error: "Invalid email or password." },
      text: expect.any(String),
    });
  });

  it("the website's password sign-in: refused (no cookie)", async () => {
    const state = purgeDuringPasswordCheck();

    const cookie = await webSignIn(PATIENT.email, PW.patient);

    expect(state.purged, "the purge ran during the sign-in").toMatchObject({ status: 200, body: { erasedAccounts: 1 } });
    expect(cookie).toBeNull();
    expect(await userRow(PATIENT.id)).toBeNull();
  });

  it("without the purge in between, the same sign-in keeps the account (200, restored)", async () => {
    const res = await login(PATIENT.email, PW.patient);

    expect(res).toMatchObject({ status: 200, body: { user: { id: PATIENT.id }, restored: true } });
    expect(await userRow(PATIENT.id)).toMatchObject({ deletionRequestedAt: null, deletionDueAt: null });
  });
});

// ================================================================ F10

describe("F10: register answers one message for an existing email, pending or not", () => {
  const SAME_ANSWER = {
    status: 409,
    body: { error: "An account with this email already exists. Sign in to use it." },
    text: expect.any(String),
  };

  it("an active account's email: 409 with the one message, nothing changes", async () => {
    const before = await snapshot();

    expect(await register(OTHER_PATIENT.email)).toEqual(SAME_ANSWER);
    expect(await snapshot()).toEqual(before);
  });

  it("the email of an account waiting for deletion: the same 409, nothing changes", async () => {
    await patientAsks();
    const before = await snapshot();

    expect(await register(PATIENT.email)).toEqual(SAME_ANSWER);
    expect(await snapshot()).toEqual(before);
  });

  it("a new email still registers (201)", async () => {
    const res = await register("new.person@example.com");

    expect(res).toMatchObject({ status: 201, body: { email: "new.person@example.com", role: "PATIENT" } });
  });
});

// ================================================================ F13

describe("F13: erasing a user whose visit or plan is still linked fails and rolls back", () => {
  /** An erase in one transaction that detaches only some of the account's rows first. */
  function eraseDetaching(models: Array<"appointment" | "subscription">) {
    return fakePrisma.$transaction(async (tx: Record<string, any>) => {
      for (const model of models) {
        await tx[model].updateMany({ where: { patientUserId: PATIENT.id }, data: { patientUserId: null } });
      }
      await tx.user.delete({ where: { id: PATIENT.id } });
    });
  }

  it.each<[string, Array<"appointment" | "subscription">]>([
    ["a visit still linked (only the plan was detached)", ["subscription"]],
    ["a plan request still linked (only the visit was detached)", ["appointment"]],
  ])("%s: the delete fails with a foreign key error and nothing changes", async (_label, detached) => {
    const before = await snapshot();

    await expect(eraseDetaching(detached)).rejects.toMatchObject({ code: "P2003" });

    expect(await snapshot()).toEqual(before);
    expect((await visitRow(V.mine)).patientUserId).toBe(PATIENT.id);
    expect((await db.subscription.findUnique({ where: { id: MY_PLAN } }))!.patientUserId).toBe(PATIENT.id);
  });

  it("with both detached first, the erase goes through", async () => {
    await eraseDetaching(["appointment", "subscription"]);

    expect(await userRow(PATIENT.id)).toBeNull();
    expect((await visitRow(V.mine)).patientUserId).toBeNull();
  });
});
