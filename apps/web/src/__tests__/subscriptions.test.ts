import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET, POST } from "@/app/api/subscriptions/route";
import type { MobileUser } from "@/lib/mobile-auth";
import { db, resetFakeDb, type Row } from "./fake-db";
import {
  defaultTestUser,
  makeMobileToken,
  makeRequest,
  mockServerSession,
  type TestRequestOptions,
} from "./helpers";

// The routes run against the in-memory fake of the Prisma client; the store
// and the route logic are the real ones.
vi.mock("@/lib/prisma", () => import("./fake-db"));

type Handler = (req: Request) => Promise<Response>;

// GET takes no argument before this row; calling it with the request is
// harmless then and required once it reads the mobile token.
const postSubscription = POST as unknown as Handler;
const listSubscriptions = GET as unknown as Handler;

/** GET /api/subscriptions/me, a route this row adds. */
async function mySubscriptionsHandler(): Promise<Handler> {
  const mod = await import("@/app/api/subscriptions/me/route");
  return mod.GET as unknown as Handler;
}

/**
 * Call a handler the way Next.js serves it: a thrown error becomes a 500.
 * The thrown message is kept in the body so a failure shows it.
 */
async function call(
  handler: Handler,
  req: Request
): Promise<{ status: number; body: any }> {
  let res: Response;
  try {
    res = await handler(req);
  } catch (err) {
    return {
      status: 500,
      body: { thrown: err instanceof Error ? err.message : String(err) },
    };
  }
  const text = await res.text();
  try {
    return { status: res.status, body: JSON.parse(text) };
  } catch {
    return { status: res.status, body: text };
  }
}

const anError = { error: expect.stringMatching(/\S/) };

const PATIENT: MobileUser = defaultTestUser;
const OTHER_PATIENT: MobileUser = {
  id: "user_test_2",
  email: "other@example.com",
  name: "Other Patient",
  role: "PATIENT",
  doctorId: null,
};
const THIRD_PATIENT: MobileUser = {
  id: "user_test_3",
  email: "third@example.com",
  name: "Third Patient",
  role: "PATIENT",
  doctorId: null,
};
const ADMIN: MobileUser = {
  id: "admin_test_1",
  email: "admin@example.com",
  name: "Clinic Admin",
  role: "ADMIN",
  doctorId: null,
};
const DOCTOR: MobileUser = {
  id: "doctor_user_test_1",
  email: "doctor@example.com",
  name: "Test Doctor",
  role: "DOCTOR",
  doctorId: null,
};

const YEARLY = {
  id: "yearly-checkup",
  name: "Yearly Checkup",
  description: "Two consultations and a liver function panel",
  price: 4999,
  durationMonths: 12,
  features: ["Two consultations", "Liver function panel"],
  highlights: ["Most Popular"],
};
const BASIC = {
  id: "basic",
  name: "Basic Care",
  description: "One consultation",
  price: 499,
  durationMonths: 12,
  features: ["One consultation"],
  highlights: [],
};

/** Sign the web session in as this user (the cookie path). */
function webSession(user: MobileUser) {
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

/** The body the website's subscribe button sends today. */
function websiteBody(plan: typeof YEARLY) {
  return { planId: plan.id, planName: plan.name, price: plan.price };
}

function subscribeRequest(body: unknown, auth: TestRequestOptions = {}) {
  return makeRequest("/api/subscriptions", { method: "POST", body, ...auth });
}

function seedSubscription(data: Row) {
  return db.subscription.create({
    data: {
      planId: YEARLY.id,
      planName: YEARLY.name,
      patientUserId: PATIENT.id,
      patientName: PATIENT.name,
      patientEmail: PATIENT.email,
      patientPhone: "9000000001",
      price: YEARLY.price,
      startDate: "2020-01-01",
      endDate: "2021-01-01",
      status: "active",
      paymentStatus: "paid",
      amountPaise: YEARLY.price * 100,
      ...data,
    },
  });
}

/** Rows as a route returns them in JSON (dates as ISO strings). */
function asJson(rows: Row[]): Row[] {
  return JSON.parse(JSON.stringify(rows));
}

function byId(rows: Row[]): Row[] {
  return [...rows].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

beforeEach(async () => {
  resetFakeDb();
  await db.plan.create({ data: YEARLY });
  await db.plan.create({ data: BASIC });
  for (const user of [PATIENT, OTHER_PATIENT, THIRD_PATIENT, ADMIN, DOCTOR]) {
    await db.user.create({
      data: { id: user.id, email: user.email, name: user.name, role: user.role },
    });
  }
});

describe("POST /api/subscriptions: a plan can no longer be taken for free", () => {
  it("records the reported request (planName X, price 1) as pending and unpaid at the Plan table's name and price", async () => {
    webSession(PATIENT);

    const res = await call(
      postSubscription,
      subscribeRequest({ planId: "yearly-checkup", planName: "X", price: 1 })
    );

    expect(res).toMatchObject({
      status: 201,
      body: {
        planId: "yearly-checkup",
        planName: "Yearly Checkup",
        price: 4999,
        amountPaise: 499900,
        status: "pending",
        paymentStatus: "unpaid",
        patientUserId: PATIENT.id,
        patientName: "Test Patient",
        patientEmail: "patient@example.com",
      },
    });
    const stored = await db.subscription.findMany();
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({
      id: res.body.id,
      planId: "yearly-checkup",
      planName: "Yearly Checkup",
      price: 4999,
      amountPaise: 499900,
      status: "pending",
      paymentStatus: "unpaid",
      patientUserId: PATIENT.id,
    });
  });

  it("ignores price, planName, status, paymentStatus and amountPaise sent in the body", async () => {
    webSession(PATIENT);

    const res = await call(
      postSubscription,
      subscribeRequest({
        planId: "basic",
        planName: "Free plan",
        price: 0,
        status: "active",
        paymentStatus: "paid",
        amountPaise: 0,
      })
    );

    const expected = {
      planId: "basic",
      planName: "Basic Care",
      price: 499,
      amountPaise: 49900,
      status: "pending",
      paymentStatus: "unpaid",
    };
    expect(res).toMatchObject({ status: 201, body: expected });
    const stored = await db.subscription.findMany();
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject(expected);
  });

  it("needs only planId: the name and price come from the plan", async () => {
    webSession(PATIENT);

    const res = await call(postSubscription, subscribeRequest({ planId: "basic" }));

    expect(res).toMatchObject({
      status: 201,
      body: {
        planId: "basic",
        planName: "Basic Care",
        price: 499,
        amountPaise: 49900,
        status: "pending",
        paymentStatus: "unpaid",
        patientUserId: PATIENT.id,
      },
    });
    expect(await db.subscription.count()).toBe(1);
  });

  it("accepts a patient's mobile Bearer token like the web session", async () => {
    const res = await call(
      postSubscription,
      subscribeRequest(websiteBody(YEARLY), { user: OTHER_PATIENT })
    );

    expect(res).toMatchObject({
      status: 201,
      body: {
        planId: "yearly-checkup",
        planName: "Yearly Checkup",
        price: 4999,
        status: "pending",
        paymentStatus: "unpaid",
        patientUserId: OTHER_PATIENT.id,
        patientName: "Other Patient",
        patientEmail: "other@example.com",
      },
    });
    const stored = await db.subscription.findMany();
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({
      patientUserId: OTHER_PATIENT.id,
      status: "pending",
    });
  });

  it("unknown planId: 404 with an error, and nothing is stored", async () => {
    webSession(PATIENT);

    const res = await call(
      postSubscription,
      subscribeRequest({ planId: "no-such-plan", planName: "X", price: 1 })
    );

    expect(res).toEqual({ status: 404, body: anError });
    expect(await db.subscription.findMany()).toEqual([]);
  });

  it.each([
    ["a body with planName and price but no planId", { planName: "Yearly Checkup", price: 4999 }],
    ["an empty JSON object", {}],
    ["no body at all", undefined],
  ])("missing planId (%s): 400 with an error, and nothing is stored", async (_label, body) => {
    webSession(PATIENT);

    const res = await call(postSubscription, subscribeRequest(body));

    expect(res).toEqual({ status: 400, body: anError });
    expect(await db.subscription.findMany()).toEqual([]);
  });

  it("a second request for the same plan while the first is pending gets 409, and only one is stored", async () => {
    webSession(PATIENT);

    const first = await call(postSubscription, subscribeRequest(websiteBody(YEARLY)));
    const second = await call(postSubscription, subscribeRequest(websiteBody(YEARLY)));

    expect(first.status).toBe(201);
    expect(second).toEqual({ status: 409, body: anError });
    const stored = await db.subscription.findMany();
    expect(stored.map((s) => s.id)).toEqual([first.body.id]);
  });

  it("an active subscription for the same plan blocks a new request with 409", async () => {
    const active = await seedSubscription({ status: "active", paymentStatus: "paid" });
    webSession(PATIENT);

    const res = await call(postSubscription, subscribeRequest(websiteBody(YEARLY)));

    expect(res).toEqual({ status: 409, body: anError });
    expect(await db.subscription.findMany()).toEqual([active]);
  });

  it("the 409 rule is per patient and per plan: another patient's request or another plan still goes through", async () => {
    await seedSubscription({
      patientUserId: OTHER_PATIENT.id,
      patientName: OTHER_PATIENT.name,
      patientEmail: OTHER_PATIENT.email,
      status: "pending",
      paymentStatus: "unpaid",
    });
    webSession(PATIENT);

    const samePlan = await call(postSubscription, subscribeRequest(websiteBody(YEARLY)));
    const otherPlan = await call(postSubscription, subscribeRequest(websiteBody(BASIC)));

    expect(samePlan.status).toBe(201);
    expect(otherPlan.status).toBe(201);
    const mine = await db.subscription.findMany({
      where: { patientUserId: PATIENT.id },
      orderBy: { createdAt: "asc" },
    });
    expect(mine.map((s) => s.planId)).toEqual(["yearly-checkup", "basic"]);
    expect(await db.subscription.count()).toBe(3);
  });

  it("a cancelled or expired subscription for the same plan does not block a new request", async () => {
    await seedSubscription({ status: "cancelled", paymentStatus: "unpaid" });
    await seedSubscription({ status: "expired", paymentStatus: "paid" });
    webSession(PATIENT);

    const res = await call(postSubscription, subscribeRequest(websiteBody(YEARLY)));

    expect(res.status).toBe(201);
    expect(await db.subscription.count()).toBe(3);
  });

  it.each<[string, () => TestRequestOptions]>([
    ["no session and no token", () => ({})],
    ["an ADMIN web session", () => (webSession(ADMIN), {})],
    ["a DOCTOR web session", () => (webSession(DOCTOR), {})],
    ["an ADMIN mobile token", () => ({ user: ADMIN })],
    ["a DOCTOR mobile token", () => ({ user: DOCTOR })],
    ["an expired patient token", () => ({ token: makeMobileToken(PATIENT, -1) })],
    [
      "a patient token whose signature belongs to another token",
      () => {
        const [body] = makeMobileToken(PATIENT).split(".");
        const [, otherSignature] = makeMobileToken(OTHER_PATIENT).split(".");
        return { token: body + "." + otherSignature };
      },
    ],
    ["a Bearer value that is not a token", () => ({ token: "not-a-token" })],
  ])("not a signed-in patient (%s): 401 with an error, and nothing is stored", async (_label, auth) => {
    const res = await call(
      postSubscription,
      subscribeRequest(websiteBody(YEARLY), auth())
    );

    expect(res).toEqual({ status: 401, body: anError });
    expect(await db.subscription.findMany()).toEqual([]);
  });
});

describe("GET /api/subscriptions: the admin list", () => {
  let seeded: Row[] = [];

  beforeEach(async () => {
    seeded = [
      await seedSubscription({ status: "active" }),
      await seedSubscription({
        planId: BASIC.id,
        planName: BASIC.name,
        price: BASIC.price,
        amountPaise: BASIC.price * 100,
        patientUserId: OTHER_PATIENT.id,
        patientName: OTHER_PATIENT.name,
        patientEmail: OTHER_PATIENT.email,
        status: "pending",
        paymentStatus: "unpaid",
      }),
    ];
  });

  it("an ADMIN web session gets every subscription", async () => {
    webSession(ADMIN);

    const res = await call(listSubscriptions, makeRequest("/api/subscriptions"));

    expect(res.status).toBe(200);
    expect(byId(res.body)).toEqual(byId(asJson(seeded)));
  });

  it("an ADMIN mobile token gets the same list", async () => {
    const res = await call(
      listSubscriptions,
      makeRequest("/api/subscriptions", { user: ADMIN })
    );

    expect(res.status).toBe(200);
    expect(byId(res.body)).toEqual(byId(asJson(seeded)));
  });

  it.each<[string, () => TestRequestOptions]>([
    ["no session and no token", () => ({})],
    ["a PATIENT web session", () => (webSession(PATIENT), {})],
    ["a PATIENT mobile token", () => ({ user: PATIENT })],
    ["a DOCTOR mobile token", () => ({ user: DOCTOR })],
  ])("not an admin (%s): 403 with an error", async (_label, auth) => {
    const res = await call(listSubscriptions, makeRequest("/api/subscriptions", auth()));

    expect(res).toEqual({ status: 403, body: anError });
  });
});

describe("GET /api/subscriptions/me: the patient's own subscriptions", () => {
  let january: Row;
  let february: Row;
  let march: Row;
  let othersApril: Row;

  beforeEach(async () => {
    january = await seedSubscription({
      status: "active",
      createdAt: new Date("2020-01-05T10:00:00.000Z"),
    });
    march = await seedSubscription({
      planId: BASIC.id,
      planName: BASIC.name,
      price: BASIC.price,
      amountPaise: BASIC.price * 100,
      status: "pending",
      paymentStatus: "unpaid",
      createdAt: new Date("2020-03-05T10:00:00.000Z"),
    });
    february = await seedSubscription({
      status: "cancelled",
      paymentStatus: "unpaid",
      createdAt: new Date("2020-02-05T10:00:00.000Z"),
    });
    othersApril = await seedSubscription({
      patientUserId: OTHER_PATIENT.id,
      patientName: OTHER_PATIENT.name,
      patientEmail: OTHER_PATIENT.email,
      status: "pending",
      paymentStatus: "unpaid",
      createdAt: new Date("2020-04-01T10:00:00.000Z"),
    });
  });

  it("a patient's web session gets only their own subscriptions, newest first", async () => {
    const mine = await mySubscriptionsHandler();
    webSession(PATIENT);

    const res = await call(mine, makeRequest("/api/subscriptions/me"));

    expect(res).toEqual({
      status: 200,
      body: asJson([march, february, january]),
    });
  });

  it("a patient's mobile token works too, and a patient with none gets an empty list", async () => {
    const mine = await mySubscriptionsHandler();

    const other = await call(
      mine,
      makeRequest("/api/subscriptions/me", { user: OTHER_PATIENT })
    );
    const none = await call(
      mine,
      makeRequest("/api/subscriptions/me", { user: THIRD_PATIENT })
    );

    expect(other).toEqual({ status: 200, body: asJson([othersApril]) });
    expect(none).toEqual({ status: 200, body: [] });
  });

  it.each<[string, () => TestRequestOptions]>([
    ["no session and no token", () => ({})],
    ["an expired patient token", () => ({ token: makeMobileToken(PATIENT, -1) })],
    ["a Bearer value that is not a token", () => ({ token: "not-a-token" })],
  ])("not signed in (%s): 401 with an error", async (_label, auth) => {
    const mine = await mySubscriptionsHandler();

    const res = await call(mine, makeRequest("/api/subscriptions/me", auth()));

    expect(res).toEqual({ status: 401, body: anError });
  });

  it("a plan requested with POST shows up first in the patient's list, pending at the plan's price", async () => {
    const mine = await mySubscriptionsHandler();
    const created = await call(
      postSubscription,
      subscribeRequest({ planId: "basic", price: 1 }, { user: OTHER_PATIENT })
    );

    const res = await call(
      mine,
      makeRequest("/api/subscriptions/me", { user: OTHER_PATIENT })
    );

    expect(created.status).toBe(201);
    expect(res.status).toBe(200);
    expect(res.body.map((s: Row) => s.id)).toEqual([created.body.id, othersApril.id]);
    expect(res.body[0]).toMatchObject({
      planId: "basic",
      planName: "Basic Care",
      price: 499,
      amountPaise: 49900,
      status: "pending",
      paymentStatus: "unpaid",
      patientUserId: OTHER_PATIENT.id,
    });
  });
});
