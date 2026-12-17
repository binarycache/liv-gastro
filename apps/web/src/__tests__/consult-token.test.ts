import { createHmac } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as appointmentsGET } from "@/app/api/appointments/route";
import type { MobileUser } from "@/lib/mobile-auth";
import { db, resetFakeDb } from "./fake-db";
import {
  defaultTestUser,
  makeMobileToken,
  makeRequest,
  mockServerSession,
  type TestRequestOptions,
} from "./helpers";

// Row s1.c5: POST /api/consult/token {appointmentId}. At the time of a video
// visit, its patient and its doctor (and nobody else, the admin included) get
// a short-lived LiveKit pass into one private room. The route runs in process
// against the in-memory fake of the Prisma client; the store, the route and
// livekit-server-sdk are the real ones. The returned JWT is decoded here
// without the SDK and its HS256 signature is checked with node:crypto, so the
// test does not trust the SDK it is checking.
vi.mock("@/lib/prisma", () => import("./fake-db"));

type Handler = (req: Request) => Promise<Response>;
const listAppointments = appointmentsGET as unknown as Handler;

/** POST /api/consult/token, the route this row adds. */
async function tokenRoute(): Promise<Handler> {
  let mod: { POST?: unknown };
  try {
    mod = await import("@/app/api/consult/token/route");
  } catch (err) {
    throw new Error(
      "POST /api/consult/token does not exist yet (apps/web/src/app/api/consult/token/route.ts): " +
        (err instanceof Error ? err.message : String(err))
    );
  }
  if (typeof mod.POST !== "function") {
    throw new Error("apps/web/src/app/api/consult/token/route.ts exports no POST handler");
  }
  return mod.POST as Handler;
}

type Result = { status: number; body: any; text: string };

/**
 * Call a handler the way Next.js serves it: a thrown error becomes a 500.
 * The thrown message is kept in the body so a failure shows it.
 */
async function call(handler: Handler, req: Request): Promise<Result> {
  let res: Response;
  try {
    res = await handler(req);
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

// ---------------------------------------------------------------- settings

const LIVEKIT_URL = "wss://liv-gastro-test.livekit.example";
const LIVEKIT_API_KEY = "APItestKey7Q2";
const LIVEKIT_API_SECRET = "test-livekit-secret-5f0c1d9e8b7a6c5d4e3f2a1b0c9d8e7f";
const SETTINGS = ["LIVEKIT_URL", "LIVEKIT_API_KEY", "LIVEKIT_API_SECRET"] as const;

function configureVideo() {
  vi.stubEnv("LIVEKIT_URL", LIVEKIT_URL);
  vi.stubEnv("LIVEKIT_API_KEY", LIVEKIT_API_KEY);
  vi.stubEnv("LIVEKIT_API_SECRET", LIVEKIT_API_SECRET);
}

/** Every setting gone, as on a server where the human has not added the keys. */
function unconfigureVideo() {
  for (const name of SETTINGS) vi.stubEnv(name, undefined);
}

// ---------------------------------------------------------------- people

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

const PATIENT: MobileUser = defaultTestUser;
const OTHER_PATIENT: MobileUser = {
  id: "user_test_2",
  email: "other@example.com",
  name: "Other Patient",
  role: "PATIENT",
  doctorId: null,
};
/** A PATIENT account whose session claims Dr. Shivam's doctorId. */
const PATIENT_WITH_DOCTOR_CLAIM: MobileUser = {
  id: "user_test_4",
  email: "claims@example.com",
  name: "Claiming Patient",
  role: "PATIENT",
  doctorId: SHIVAM.id,
};
const ADMIN: MobileUser = {
  id: "admin_test_1",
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
/** A DOCTOR account that is not linked to any doctor record. */
const DR_UNLINKED: MobileUser = {
  id: "doctor_user_unlinked",
  email: "unlinked@example.com",
  name: "Dr. Unlinked",
  role: "DOCTOR",
  doctorId: null,
};

/** Who calls, and how: the app's Bearer token or the website's cookie session. */
type Caller = { via: "bearer" | "web"; user: MobileUser } | null;
const bearer = (user: MobileUser): Caller => ({ via: "bearer", user });
const web = (user: MobileUser): Caller => ({ via: "web", user });

function authFor(caller: Caller): TestRequestOptions {
  if (!caller) return {};
  if (caller.via === "web") {
    mockServerSession({
      user: {
        id: caller.user.id,
        email: caller.user.email,
        name: caller.user.name,
        role: caller.user.role,
        doctorId: caller.user.doctorId ?? null,
      },
    });
    return {};
  }
  return { user: caller.user };
}

/** POST /api/consult/token with this JSON body, as this caller. */
async function requestToken(body: unknown, caller: Caller): Promise<Result> {
  const handler = await tokenRoute();
  return call(
    handler,
    makeRequest("/api/consult/token", { method: "POST", body, ...authFor(caller) })
  );
}

/** POST /api/consult/token with a raw body that is not JSON. */
async function requestTokenRaw(raw: string, user: MobileUser): Promise<Result> {
  const handler = await tokenRoute();
  const req = new Request("http://localhost:3000/api/consult/token", {
    method: "POST",
    headers: {
      authorization: "Bearer " + makeMobileToken(user),
      "content-type": "application/json",
    },
    body: raw,
  });
  return call(handler, req);
}

// ---------------------------------------------------------------- visits

// Slot dates and times are clinic time in Lucknow (UTC+05:30). Each visit
// below names its start in UTC as a literal, worked out by hand:
// 12:00 in Lucknow is 06:30 UTC.
type Visit = {
  id: string;
  doctorId: string;
  date: string;
  time: string;
  /** The slot start in UTC. */
  start: string;
  mode: string;
  status: string;
  /** null: booked on the website without an account. */
  patient: MobileUser | null;
};

function visit(
  id: string,
  doctorId: string,
  time: string,
  start: string,
  mode: string,
  status: string,
  patient: MobileUser | null
): Visit {
  return { id, doctorId, date: "2031-03-10", time, start, mode, status, patient };
}

const V = {
  main: visit("main", SHIVAM.id, "12:00", "2031-03-10T06:30:00.000Z", "video", "confirmed", PATIENT),
  pending: visit("pending", SHIVAM.id, "13:00", "2031-03-10T07:30:00.000Z", "video", "pending", PATIENT),
  clinic: visit("clinic", SHIVAM.id, "14:00", "2031-03-10T08:30:00.000Z", "clinic", "confirmed", PATIENT),
  cancelled: visit("cancelled", SHIVAM.id, "15:00", "2031-03-10T09:30:00.000Z", "video", "cancelled", PATIENT),
  completed: visit("completed", SHIVAM.id, "16:00", "2031-03-10T10:30:00.000Z", "video", "completed", PATIENT),
  noShow: visit("no_show", SHIVAM.id, "17:00", "2031-03-10T11:30:00.000Z", "video", "no-show", PATIENT),
  guest: visit("guest", SHIVAM.id, "18:00", "2031-03-10T12:30:00.000Z", "video", "confirmed", null),
  akanksha: visit("akanksha", AKANKSHA.id, "12:00", "2031-03-10T06:30:00.000Z", "video", "confirmed", OTHER_PATIENT),
};

/** The main visit starts at 06:30 UTC; Join opens 15 minutes before and ends 60 after. */
const MAIN_OPENS = "2031-03-10T06:15:00.000Z";
const MAIN_ENDS = "2031-03-10T07:30:00.000Z";

/** Move the clock to this instant (an ISO string in UTC). */
function at(iso: string) {
  vi.setSystemTime(new Date(iso));
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  at("2031-03-10T06:25:00.000Z"); // five minutes before the main visit
  configureVideo();
  resetFakeDb();
  await db.doctor.create({ data: SHIVAM });
  await db.doctor.create({ data: AKANKSHA });
  for (const user of [PATIENT, OTHER_PATIENT, ADMIN, DR_SHIVAM, DR_AKANKSHA, DR_UNLINKED]) {
    await db.user.create({
      data: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        doctorId: user.doctorId ?? null,
      },
    });
  }
  // The claiming patient exists, but the doctor link lives only in the token.
  await db.user.create({
    data: {
      id: PATIENT_WITH_DOCTOR_CLAIM.id,
      email: PATIENT_WITH_DOCTOR_CLAIM.email,
      name: PATIENT_WITH_DOCTOR_CLAIM.name,
      role: "PATIENT",
      doctorId: null,
    },
  });
  for (const v of Object.values(V)) {
    await db.scheduleSlot.create({
      data: {
        id: "slot_" + v.id,
        doctorId: v.doctorId,
        date: v.date,
        time: v.time,
        booked: v.status !== "cancelled",
      },
    });
    await db.appointment.create({
      data: {
        id: v.id,
        doctorId: v.doctorId,
        slotId: "slot_" + v.id,
        patientUserId: v.patient ? v.patient.id : null,
        patientName: v.patient ? v.patient.name : PATIENT.name,
        patientEmail: v.patient ? v.patient.email : PATIENT.email,
        patientPhone: "9000000001",
        reason: "Follow-up",
        mode: v.mode,
        status: v.status,
        paymentStatus: v.status === "pending" ? "unpaid" : "paid",
        consentAt: v.mode === "video" ? new Date("2031-03-01T10:00:00.000Z") : null,
      },
    });
  }
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

// ---------------------------------------------------------------- tokens

type Jwt = { header: any; payload: any; signatureOk: boolean };

/** Decode a JWT and check its HS256 signature with the test secret. */
function decodeJwt(token: string): Jwt {
  const parts = token.split(".");
  expect(parts).toHaveLength(3);
  const [head, body, sig] = parts;
  const expected = createHmac("sha256", LIVEKIT_API_SECRET)
    .update(head + "." + body)
    .digest("base64url");
  return {
    header: JSON.parse(Buffer.from(head, "base64url").toString("utf8")),
    payload: JSON.parse(Buffer.from(body, "base64url").toString("utf8")),
    signatureOk: sig === expected,
  };
}

/** Grants the pass must never carry. */
const FORBIDDEN_GRANTS = ["roomCreate", "roomAdmin", "roomList", "roomRecord", "recorder"];

type Expected = { roomName: string; identity: string; name: string; expiresAt: string };

/** A 200 whose body and LiveKit token are exactly the pass described. */
function expectPass(res: Result, want: Expected) {
  expect(res.status, res.text).toBe(200);
  expect(res.body).toEqual({
    url: LIVEKIT_URL,
    token: expect.any(String),
    roomName: want.roomName,
    identity: want.identity,
    expiresAt: want.expiresAt,
  });
  expect(res.text).not.toContain(LIVEKIT_API_SECRET);

  const { header, payload, signatureOk } = decodeJwt(res.body.token);
  expect(signatureOk).toBe(true);
  expect(header.alg).toBe("HS256");
  expect(payload.iss).toBe(LIVEKIT_API_KEY);
  expect(payload.sub).toBe(want.identity);
  expect(payload.name).toBe(want.name);
  expect(payload.exp).toBe(Date.parse(want.expiresAt) / 1000);
  // Never more than 2 hours from now.
  expect(payload.exp - Date.now() / 1000).toBeLessThanOrEqual(2 * 60 * 60);
  expect(payload.video.room).toBe(want.roomName);
  expect(payload.video.roomJoin).toBe(true);
  expect(payload.video.canPublish).toBe(true);
  expect(payload.video.canSubscribe).toBe(true);
  for (const grant of FORBIDDEN_GRANTS) {
    expect({ grant, value: payload.video[grant] ?? false }).toEqual({ grant, value: false });
  }
}

/** A refusal: this status, and no pass in the body. */
function expectRefused(res: Result, status: number) {
  expect(res.status, res.text).toBe(status);
  expect(res.body?.token).toBeUndefined();
  expect(res.text).not.toContain(LIVEKIT_API_SECRET);
}

const MAIN_PATIENT_PASS: Expected = {
  roomName: "consult-main",
  identity: "patient-user_test_1",
  name: "Test Patient",
  expiresAt: MAIN_ENDS,
};
const MAIN_DOCTOR_PASS: Expected = {
  roomName: "consult-main",
  identity: "doctor-doc_shivam",
  name: "Dr. Shivam Bajpai",
  expiresAt: MAIN_ENDS,
};

// ---------------------------------------------------------------- tests

describe("POST /api/consult/token: the visit's own patient and doctor get a pass", () => {
  it.each([
    ["the app", bearer(PATIENT)],
    ["the website", web(PATIENT)],
  ])("the patient signed in through %s joins room consult-main as patient-<userId>", async (_via, caller) => {
    const res = await requestToken({ appointmentId: "main" }, caller);
    expectPass(res, MAIN_PATIENT_PASS);
  });

  it.each([
    ["the app", bearer(DR_SHIVAM)],
    ["the website", web(DR_SHIVAM)],
  ])("the visit's doctor signed in through %s joins the same room as doctor-<doctorId>", async (_via, caller) => {
    at("2031-03-10T07:00:00.000Z"); // 30 minutes into the visit
    const res = await requestToken({ appointmentId: "main" }, caller);
    expectPass(res, MAIN_DOCTOR_PASS);
  });

  it("a pending video visit is still active and gets a pass for its own room", async () => {
    at("2031-03-10T07:25:00.000Z"); // five minutes before 07:30 UTC
    const res = await requestToken({ appointmentId: "pending" }, bearer(PATIENT));
    expectPass(res, {
      roomName: "consult-pending",
      identity: "patient-user_test_1",
      name: "Test Patient",
      expiresAt: "2031-03-10T08:30:00.000Z",
    });
  });

  it("the patient's pass is signed with the secret but never shows it, and nothing logs it", async () => {
    const methods = ["log", "info", "warn", "error", "debug"] as const;
    const spies = methods.map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
    try {
      const res = await requestToken({ appointmentId: "main" }, bearer(PATIENT));
      expectPass(res, MAIN_PATIENT_PASS);
      const logged = spies
        .flatMap((s) => s.mock.calls.flat())
        .map((a) => (a instanceof Error ? a.message + " " + a.stack : typeof a === "string" ? a : JSON.stringify(a)))
        .join("\n");
      expect(logged).not.toContain(LIVEKIT_API_SECRET);
    } finally {
      for (const s of spies) s.mockRestore();
    }
  });
});

describe("POST /api/consult/token: who is refused", () => {
  it.each([
    ["no session and no token", null as Caller],
    ["a Bearer token that does not verify", "bad-token" as const],
  ])("401 with %s", async (_what, who) => {
    const res =
      who === "bad-token"
        ? await call(
            await tokenRoute(),
            makeRequest("/api/consult/token", {
              method: "POST",
              body: { appointmentId: "main" },
              token: "not.a-real-token",
            })
          )
        : await requestToken({ appointmentId: "main" }, who);
    expectRefused(res, 401);
  });

  it("401 comes before reading the body: a signed-out caller with no id is still 401", async () => {
    const res = await requestToken({}, null);
    expectRefused(res, 401);
  });

  it.each([
    ["no appointmentId", {}],
    ["a number", { appointmentId: 42 }],
    ["an object", { appointmentId: { not: "main" } }],
    ["a list", { appointmentId: ["main"] }],
    ["a JSON null body", null],
  ])("400 when the body has %s instead of an appointmentId string", async (_what, body) => {
    const res = await requestToken(body, bearer(PATIENT));
    expectRefused(res, 400);
  });

  it("400 when the body is not JSON", async () => {
    const res = await requestTokenRaw("{appointmentId: main", PATIENT);
    expectRefused(res, 400);
  });

  it("404 for an appointment that does not exist", async () => {
    const res = await requestToken({ appointmentId: "no_such_visit" }, bearer(PATIENT));
    expectRefused(res, 404);
  });

  it.each([
    ["another patient", bearer(OTHER_PATIENT)],
    ["the admin (consult privacy)", web(ADMIN)],
    ["the admin through the app", bearer(ADMIN)],
    ["another doctor", bearer(DR_AKANKSHA)],
    ["a doctor account linked to no doctor", web(DR_UNLINKED)],
    ["a PATIENT whose token claims the visit's doctorId", bearer(PATIENT_WITH_DOCTOR_CLAIM)],
  ])("403 for %s", async (_who, caller) => {
    const res = await requestToken({ appointmentId: "main" }, caller);
    expectRefused(res, 403);
  });

  it("403 for Dr. Shivam on Dr. Akanksha's video visit at its time", async () => {
    const res = await requestToken({ appointmentId: "akanksha" }, bearer(DR_SHIVAM));
    expectRefused(res, 403);
  });

  it("403 for a signed-in patient on a visit booked without an account, even with the same email", async () => {
    at("2031-03-10T12:25:00.000Z"); // five minutes before the guest visit
    const res = await requestToken({ appointmentId: "guest" }, bearer(PATIENT));
    expectRefused(res, 403);
  });

  it("a stranger learns nothing past 403: not that the visit is cancelled", async () => {
    at("2031-03-10T09:25:00.000Z");
    const res = await requestToken({ appointmentId: "cancelled" }, bearer(OTHER_PATIENT));
    expectRefused(res, 403);
    expect(res.body?.code).toBeUndefined();
  });

  it("a stranger learns nothing past 403: not that the visit is a clinic visit", async () => {
    at("2031-03-10T08:25:00.000Z");
    const res = await requestToken({ appointmentId: "clinic" }, web(ADMIN));
    expectRefused(res, 403);
    expect(res.body?.code).toBeUndefined();
  });

  it("a stranger learns nothing past 403: not when the room opens", async () => {
    at("2031-03-09T10:00:00.000Z"); // the day before
    const res = await requestToken({ appointmentId: "main" }, bearer(OTHER_PATIENT));
    expectRefused(res, 403);
    expect(res.body?.code).toBeUndefined();
    expect(res.body?.opensAt).toBeUndefined();
  });
});

describe("POST /api/consult/token: only an active video visit", () => {
  it("409 NOT_VIDEO for the patient's own clinic visit at its time", async () => {
    at("2031-03-10T08:25:00.000Z");
    const res = await requestToken({ appointmentId: "clinic" }, bearer(PATIENT));
    expectRefused(res, 409);
    expect(res.body).toMatchObject({ code: "NOT_VIDEO" });
  });

  it.each([
    ["cancelled", "cancelled", "2031-03-10T09:25:00.000Z"],
    ["completed", "completed", "2031-03-10T10:25:00.000Z"],
    ["no-show", "no_show", "2031-03-10T11:25:00.000Z"],
  ])("409 NOT_ACTIVE for the patient's own %s video visit inside its window", async (_status, id, now) => {
    at(now);
    const res = await requestToken({ appointmentId: id }, bearer(PATIENT));
    expectRefused(res, 409);
    expect(res.body).toMatchObject({ code: "NOT_ACTIVE" });
  });

  it("409 NOT_ACTIVE for the doctor too, on their own cancelled visit", async () => {
    at("2031-03-10T09:25:00.000Z");
    const res = await requestToken({ appointmentId: "cancelled" }, web(DR_SHIVAM));
    expectRefused(res, 409);
    expect(res.body).toMatchObject({ code: "NOT_ACTIVE" });
  });
});

describe("POST /api/consult/token: the time window (start minus 15 minutes to start plus 60)", () => {
  it.each([
    ["16 minutes before the start", "2031-03-10T06:14:00.000Z"],
    ["one second before Join opens", "2031-03-10T06:14:59.000Z"],
    ["the day before", "2031-03-09T06:30:00.000Z"],
  ])("409 TOO_EARLY with opensAt %s", async (_when, now) => {
    at(now);
    const res = await requestToken({ appointmentId: "main" }, bearer(PATIENT));
    expectRefused(res, 409);
    expect(res.body).toMatchObject({ code: "TOO_EARLY", opensAt: MAIN_OPENS });
  });

  it("exactly 15 minutes before the start the pass is given and lasts to the window end (75 minutes)", async () => {
    at(MAIN_OPENS);
    const res = await requestToken({ appointmentId: "main" }, bearer(PATIENT));
    expectPass(res, MAIN_PATIENT_PASS);
    expect(decodeJwt(res.body.token).payload.exp - Date.parse(MAIN_OPENS) / 1000).toBe(75 * 60);
  });

  it("59 minutes after the start the pass is given and ends at the window end, one minute later", async () => {
    at("2031-03-10T07:29:00.000Z");
    const res = await requestToken({ appointmentId: "main" }, bearer(DR_SHIVAM));
    expectPass(res, MAIN_DOCTOR_PASS);
    expect(decodeJwt(res.body.token).payload.exp - Date.parse("2031-03-10T07:29:00.000Z") / 1000).toBe(60);
  });

  it.each([
    ["one second after the window end", "2031-03-10T07:30:01.000Z"],
    ["61 minutes after the start", "2031-03-10T07:31:00.000Z"],
    ["the next day", "2031-03-11T06:30:00.000Z"],
  ])("409 ENDED %s", async (_when, now) => {
    at(now);
    const res = await requestToken({ appointmentId: "main" }, bearer(PATIENT));
    expectRefused(res, 409);
    expect(res.body).toMatchObject({ code: "ENDED" });
  });
});

describe("POST /api/consult/token: video not configured", () => {
  const NOT_CONFIGURED = { code: "VIDEO_NOT_CONFIGURED", error: "Video consults are not set up yet." };

  it.each(SETTINGS.flatMap((name) => [[name, "unset", undefined] as const, [name, "empty", ""] as const]))(
    "503 VIDEO_NOT_CONFIGURED for the visit's patient in the window when %s is %s",
    async (name, _how, value) => {
      vi.stubEnv(name, value);
      const res = await requestToken({ appointmentId: "main" }, bearer(PATIENT));
      expectRefused(res, 503);
      expect(res.body).toMatchObject(NOT_CONFIGURED);
    }
  );

  it("503 for the visit's doctor when no setting is there at all", async () => {
    unconfigureVideo();
    const res = await requestToken({ appointmentId: "main" }, web(DR_SHIVAM));
    expectRefused(res, 503);
    expect(res.body).toMatchObject(NOT_CONFIGURED);
  });

  it("with the URL missing, the 503 never carries the secret and nothing logs it", async () => {
    vi.stubEnv("LIVEKIT_URL", undefined);
    const methods = ["log", "info", "warn", "error", "debug"] as const;
    const spies = methods.map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
    try {
      const res = await requestToken({ appointmentId: "main" }, bearer(PATIENT));
      expectRefused(res, 503);
      expect(res.body).toMatchObject(NOT_CONFIGURED);
      const logged = spies
        .flatMap((s) => s.mock.calls.flat())
        .map((a) => (a instanceof Error ? a.message + " " + a.stack : typeof a === "string" ? a : JSON.stringify(a)))
        .join("\n");
      expect(logged).not.toContain(LIVEKIT_API_SECRET);
    } finally {
      for (const s of spies) s.mockRestore();
    }
  });

  it("the settings check comes after the access rules: signed out is 401", async () => {
    unconfigureVideo();
    const res = await requestToken({ appointmentId: "main" }, null);
    expectRefused(res, 401);
  });

  it("the settings check comes after the access rules: an unknown visit is 404", async () => {
    unconfigureVideo();
    const res = await requestToken({ appointmentId: "no_such_visit" }, bearer(PATIENT));
    expectRefused(res, 404);
  });

  it.each([
    ["another patient", bearer(OTHER_PATIENT)],
    ["the admin", web(ADMIN)],
    ["another doctor", bearer(DR_AKANKSHA)],
  ])("the settings check comes after the access rules: %s gets 403, not 503", async (_who, caller) => {
    unconfigureVideo();
    const res = await requestToken({ appointmentId: "main" }, caller);
    expectRefused(res, 403);
    expect(res.body?.code).toBeUndefined();
  });
});

describe("GET /api/appointments tells the app when Join opens", () => {
  it.each([
    ["the patient", bearer(PATIENT)],
    ["the doctor", web(DR_SHIVAM)],
    ["the admin", web(ADMIN)],
  ])("%s sees videoOpensAt (start minus 15 minutes) on video visits and none on clinic visits", async (_who, caller) => {
    const res = await call(listAppointments, makeRequest("/api/appointments", authFor(caller)));
    expect(res.status, res.text).toBe(200);
    const byId = new Map<string, any>((res.body as any[]).map((a) => [a.id, a]));
    expect(byId.get("main")).toMatchObject({ id: "main", mode: "video", videoOpensAt: MAIN_OPENS });
    expect(byId.get("pending")).toMatchObject({
      id: "pending",
      mode: "video",
      videoOpensAt: "2031-03-10T07:15:00.000Z",
    });
    expect(byId.get("clinic")).toMatchObject({ id: "clinic", mode: "clinic" });
    expect(byId.get("clinic").videoOpensAt ?? null).toBeNull();
  });
});

describe("apps/web/.env.example names the video settings without values", () => {
  it("lists LIVEKIT_URL, LIVEKIT_API_KEY and LIVEKIT_API_SECRET, the key and secret empty", () => {
    const path = fileURLToPath(new URL("../../.env.example", import.meta.url));
    expect(existsSync(path), "apps/web/.env.example is missing").toBe(true);
    const text = readFileSync(path, "utf8");
    expect(text).toMatch(/^LIVEKIT_URL=/m);
    expect(text).toMatch(/^LIVEKIT_API_KEY=(""|'')?[ \t]*\r?$/m);
    expect(text).toMatch(/^LIVEKIT_API_SECRET=(""|'')?[ \t]*\r?$/m);
  });
});
