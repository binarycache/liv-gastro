import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PATCH, POST } from "@/app/api/appointments/route";
import type { MobileUser } from "@/lib/mobile-auth";
import { db, resetFakeDb, type Row } from "./fake-db";
import {
  defaultTestUser,
  makeMobileToken,
  makeRequest,
  mockServerSession,
  type TestRequestOptions,
} from "./helpers";

// Row s1.c4: PATCH /api/appointments {id, action, slotId?}. Patients cancel
// and reschedule their own visits, doctors cancel, complete and mark no-show
// on their own doctor's visits, the admin does all of it, and nobody touches
// anyone else's. The routes run against the in-memory fake of the Prisma
// client; the store and the route logic are the real ones. The fake takes no
// locks, so requests sent together interleave at every await, the way
// concurrent requests do.
vi.mock("@/lib/prisma", () => import("./fake-db"));

type Handler = (req: Request) => Promise<Response>;
const patchAppointment = PATCH as unknown as Handler;
const postAppointment = POST as unknown as Handler;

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

// Monday 10 March 2031, 06:00 UTC, which is 11:30 in Lucknow (UTC+05:30).
const NOW = new Date("2031-03-10T06:00:00.000Z");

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

type Visit = {
  id: string;
  slotId: string;
  doctorId: string;
  date: string;
  time: string;
  patient: MobileUser;
  status: string;
  mode: string;
};

function visit(
  id: string,
  doctorId: string,
  date: string,
  time: string,
  patient: MobileUser,
  status: string,
  mode = "clinic"
): Visit {
  return { id, slotId: "slot_" + id, doctorId, date, time, patient, status, mode };
}

// Times are Lucknow clinic time; now is 11:30 on 2031-03-10.
const V = {
  pending: visit("pending", SHIVAM.id, "2031-03-11", "18:00", PATIENT, "pending"),
  confirmed: visit("confirmed", SHIVAM.id, "2031-03-11", "18:30", PATIENT, "confirmed", "video"),
  other: visit("other", SHIVAM.id, "2031-03-11", "19:00", OTHER_PATIENT, "pending"),
  /** Starts in 10 minutes. */
  soon: visit("soon", SHIVAM.id, "2031-03-10", "11:40", PATIENT, "confirmed"),
  /** Starts in exactly 15 minutes. */
  edge: visit("edge", SHIVAM.id, "2031-03-10", "11:45", PATIENT, "pending"),
  /** Starts in 16 minutes. */
  early: visit("early", SHIVAM.id, "2031-03-10", "11:46", PATIENT, "pending"),
  /** Started 90 minutes ago. */
  started: visit("started", SHIVAM.id, "2031-03-10", "10:00", PATIENT, "confirmed"),
  yesterday: visit("yesterday", SHIVAM.id, "2031-03-09", "19:00", PATIENT, "confirmed"),
  akanksha: visit("akanksha", AKANKSHA.id, "2031-03-11", "18:00", PATIENT, "pending"),
  cancelled: visit("cancelled", SHIVAM.id, "2031-03-10", "11:35", PATIENT, "cancelled"),
  completed: visit("completed", SHIVAM.id, "2031-03-10", "11:38", PATIENT, "completed"),
  noShow: visit("no_show", SHIVAM.id, "2031-03-10", "11:42", PATIENT, "no-show"),
};

const FREE = {
  shivam1: { id: "slot_free_shivam_0312_1000", doctorId: SHIVAM.id, date: "2031-03-12", time: "10:00" },
  shivam2: { id: "slot_free_shivam_0312_1030", doctorId: SHIVAM.id, date: "2031-03-12", time: "10:30" },
  shivamPast: { id: "slot_free_shivam_0310_1100", doctorId: SHIVAM.id, date: "2031-03-10", time: "11:00" },
  akanksha: { id: "slot_free_akanksha_0312_1000", doctorId: AKANKSHA.id, date: "2031-03-12", time: "10:00" },
};

/** Sign the web session in as this user (the cookie path the website uses). */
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

/** PATCH /api/appointments with this body, as this caller. */
function act(body: unknown, auth: TestRequestOptions) {
  return call(
    patchAppointment,
    makeRequest("/api/appointments", { method: "PATCH", body, ...auth })
  );
}

function book(slot: { id: string; doctorId: string }, user: MobileUser) {
  return call(
    postAppointment,
    makeRequest("/api/appointments", {
      method: "POST",
      body: { doctorId: slot.doctorId, slotId: slot.id, patientPhone: "9000000003" },
      user,
    })
  );
}

async function appt(id: string): Promise<Row | null> {
  return db.appointment.findUnique({ where: { id } });
}

async function slotBooked(id: string): Promise<boolean | undefined> {
  return (await db.scheduleSlot.findUnique({ where: { id } }))?.booked;
}

/** Every appointment and slot row, for "nothing changed" checks. */
async function snapshot() {
  return {
    appointments: await db.appointment.findMany({ orderBy: { id: "asc" } }),
    slots: await db.scheduleSlot.findMany({ orderBy: { id: "asc" } }),
  };
}

/** Statuses that keep a slot taken; only a cancel gives the slot back. */
const HOLDS = ["pending", "confirmed", "completed", "no-show"];

/**
 * The bad states the packet rules out: a cancelled visit whose slot is still
 * booked, two visits on one slot, a booked slot with no visit, and the
 * reverse (a free slot under a live visit, which lets a second patient in).
 */
async function badStates(): Promise<string[]> {
  const slots = await db.scheduleSlot.findMany();
  const appts = await db.appointment.findMany();
  const out: string[] = [];
  for (const s of slots) {
    const held = appts.filter((a) => a.slotId === s.id && HOLDS.includes(a.status));
    if (held.length > 1) {
      out.push("slot " + s.id + " is held by " + held.map((a) => a.id + " (" + a.status + ")").join(" and "));
    }
    if (s.booked && held.length === 0) {
      out.push("slot " + s.id + " is booked but no live appointment holds it");
    }
    if (!s.booked && held.length > 0) {
      out.push("slot " + s.id + " is free but " + held[0].id + " (" + held[0].status + ") holds it");
    }
  }
  for (const a of appts) {
    if (HOLDS.includes(a.status) && !slots.some((s) => s.id === a.slotId)) {
      out.push(a.id + " (" + a.status + ") holds a slot that does not exist");
    }
  }
  return out;
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  resetFakeDb();
  await db.doctor.create({ data: SHIVAM });
  await db.doctor.create({ data: AKANKSHA });
  for (const user of [PATIENT, OTHER_PATIENT, THIRD_PATIENT, ADMIN, DR_SHIVAM, DR_AKANKSHA, DR_UNLINKED]) {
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
  for (const v of Object.values(V)) {
    await db.scheduleSlot.create({
      data: {
        id: v.slotId,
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
        slotId: v.slotId,
        patientUserId: v.patient.id,
        patientName: v.patient.name,
        patientEmail: v.patient.email,
        patientPhone: "9000000001",
        reason: "Follow-up",
        mode: v.mode,
        consentAt: v.mode === "video" ? new Date("2031-03-01T04:00:00.000Z") : null,
        status: v.status,
      },
    });
  }
  for (const s of Object.values(FREE)) {
    await db.scheduleSlot.create({ data: { ...s, booked: false } });
  }
  expect(await badStates()).toEqual([]);
});

afterEach(async () => {
  // Whatever a test did, none of the bad states may be left behind.
  try {
    expect(await badStates()).toEqual([]);
  } finally {
    vi.useRealTimers();
  }
});

describe("a patient cancels or reschedules their own visit", () => {
  it("cancel a pending visit: 200, the visit is cancelled, its slot is free again, and nothing else changes", async () => {
    const before = await snapshot();

    const res = await act({ id: V.pending.id, action: "cancel" }, { user: PATIENT });

    expect(res.status).toBe(200);
    const { status: _status, slotId: _slotId, ...unchanged } = before.appointments.find(
      (a) => a.id === V.pending.id
    )!;
    expect(await appt(V.pending.id)).toMatchObject({ ...unchanged, status: "cancelled" });
    expect(await slotBooked(V.pending.slotId)).toBe(false);
    const after = await snapshot();
    expect(after.appointments.filter((a) => a.id !== V.pending.id)).toEqual(
      before.appointments.filter((a) => a.id !== V.pending.id)
    );
    expect(after.slots.filter((s) => s.id !== V.pending.slotId)).toEqual(
      before.slots.filter((s) => s.id !== V.pending.slotId)
    );
  });

  it("cancel a confirmed video visit from the website session: 200, cancelled, slot free", async () => {
    webSession(PATIENT);

    const res = await act({ id: V.confirmed.id, action: "cancel" }, {});

    expect(res.status).toBe(200);
    expect(await appt(V.confirmed.id)).toMatchObject({ status: "cancelled", mode: "video" });
    expect(await slotBooked(V.confirmed.slotId)).toBe(false);
  });

  it("reschedule a pending visit to a free later slot of the same doctor: 200, the visit moves, stays pending, old slot free, new slot booked", async () => {
    const before = await appt(V.pending.id);

    const res = await act(
      { id: V.pending.id, action: "reschedule", slotId: FREE.shivam1.id },
      { user: PATIENT }
    );

    expect(res.status).toBe(200);
    expect(await appt(V.pending.id)).toEqual({ ...before, slotId: FREE.shivam1.id });
    expect(await slotBooked(V.pending.slotId)).toBe(false);
    expect(await slotBooked(FREE.shivam1.id)).toBe(true);
  });

  it("reschedule a confirmed visit: it stays confirmed on the new slot", async () => {
    const res = await act(
      { id: V.confirmed.id, action: "reschedule", slotId: FREE.shivam2.id },
      { user: PATIENT }
    );

    expect(res.status).toBe(200);
    expect(await appt(V.confirmed.id)).toMatchObject({
      slotId: FREE.shivam2.id,
      status: "confirmed",
      mode: "video",
    });
    expect(await slotBooked(V.confirmed.slotId)).toBe(false);
    expect(await slotBooked(FREE.shivam2.id)).toBe(true);
  });

  it.each<[string, () => Row]>([
    ["a slot of another doctor", () => ({ slotId: FREE.akanksha.id })],
    ["a slot in the past (11:00 today; now is 11:30)", () => ({ slotId: FREE.shivamPast.id })],
    ["no slotId", () => ({})],
    ["an empty slotId", () => ({ slotId: "" })],
    ["a slotId that is not a string", () => ({ slotId: 42 })],
    ["a slotId that is a list", () => ({ slotId: [FREE.shivam1.id] })],
  ])("reschedule to %s: 400, nothing changes", async (_label, extra) => {
    const before = await snapshot();

    const res = await act(
      { id: V.pending.id, action: "reschedule", ...extra() },
      { user: PATIENT }
    );

    expect(res).toEqual({ status: 400, body: anError });
    expect(await snapshot()).toEqual(before);
  });

  it("reschedule to a slot another patient already holds: 409, nothing changes", async () => {
    const before = await snapshot();

    const res = await act(
      { id: V.pending.id, action: "reschedule", slotId: V.other.slotId },
      { user: PATIENT }
    );

    expect(res).toEqual({ status: 409, body: anError });
    expect(await snapshot()).toEqual(before);
  });

  it("reschedule to a slot that does not exist: 400 or 404, nothing changes", async () => {
    const before = await snapshot();

    const res = await act(
      { id: V.pending.id, action: "reschedule", slotId: "slot_missing" },
      { user: PATIENT }
    );

    expect([400, 404], "status " + res.status).toContain(res.status);
    expect(res.body).toEqual(anError);
    expect(await snapshot()).toEqual(before);
  });

  it("reschedule to the slot the visit already has: the visit keeps its slot and the slot stays booked", async () => {
    const before = await snapshot();

    const res = await act(
      { id: V.pending.id, action: "reschedule", slotId: V.pending.slotId },
      { user: PATIENT }
    );

    expect([200, 400, 409], "status " + res.status).toContain(res.status);
    expect(await snapshot()).toEqual(before);
  });

  it.each(["cancel", "reschedule"])("%s a visit whose slot already started (10:00 today): refused, nothing changes", async (action) => {
    const before = await snapshot();

    const res = await act(
      { id: V.started.id, action, slotId: FREE.shivam1.id },
      { user: PATIENT }
    );

    expect([400, 403, 409], "status " + res.status).toContain(res.status);
    expect(res.body).toEqual(anError);
    expect(await snapshot()).toEqual(before);
  });

  it.each(["complete", "no-show"])("a patient cannot %s their own visit: 403, nothing changes", async (action) => {
    const before = await snapshot();

    const res = await act({ id: V.soon.id, action }, { user: PATIENT });

    expect(res).toEqual({ status: 403, body: anError });
    expect(await snapshot()).toEqual(before);
  });

  it.each<[string, () => Row]>([
    ["cancel", () => ({ id: V.other.id, action: "cancel" })],
    ["reschedule", () => ({ id: V.other.id, action: "reschedule", slotId: FREE.shivam1.id })],
    [
      "cancel (with the other patient's id and role ADMIN claimed in the body)",
      () => ({ id: V.other.id, action: "cancel", patientUserId: OTHER_PATIENT.id, userId: OTHER_PATIENT.id, role: "ADMIN" }),
    ],
  ])("a patient cannot %s another patient's visit: 403, nothing changes", async (_label, body) => {
    const before = await snapshot();

    const res = await act(body(), { user: PATIENT });

    expect(res).toEqual({ status: 403, body: anError });
    expect(await snapshot()).toEqual(before);
  });
});

describe("a doctor runs their own visits: cancel, complete, no-show", () => {
  it("Dr. Shivam cancels his patient's visit: 200, cancelled, slot free", async () => {
    const res = await act({ id: V.pending.id, action: "cancel" }, { user: DR_SHIVAM });

    expect(res.status).toBe(200);
    expect((await appt(V.pending.id))?.status).toBe("cancelled");
    expect(await slotBooked(V.pending.slotId)).toBe(false);
  });

  it.each<[string, () => Visit, string, string]>([
    ["complete a visit that starts in 10 minutes", () => V.soon, "complete", "completed"],
    ["mark no-show on a visit that starts in 10 minutes", () => V.soon, "no-show", "no-show"],
    ["complete a visit that starts in exactly 15 minutes", () => V.edge, "complete", "completed"],
    ["mark no-show on a visit that starts in exactly 15 minutes", () => V.edge, "no-show", "no-show"],
    ["complete a visit that started 90 minutes ago", () => V.started, "complete", "completed"],
    ["mark no-show on a visit from yesterday", () => V.yesterday, "no-show", "no-show"],
  ])("Dr. Shivam can %s: 200, the status is set and the slot stays booked", async (_label, pick, action, status) => {
    const v = pick();
    const before = await appt(v.id);

    const res = await act({ id: v.id, action }, { user: DR_SHIVAM });

    expect(res.status).toBe(200);
    expect(await appt(v.id)).toEqual({ ...before, status });
    expect(await slotBooked(v.slotId)).toBe(true);
  });

  it("Dr. Shivam's web session completes a visit (the website path works too)", async () => {
    webSession(DR_SHIVAM);

    const res = await act({ id: V.soon.id, action: "complete" }, {});

    expect(res.status).toBe(200);
    expect((await appt(V.soon.id))?.status).toBe("completed");
  });

  it.each<[string, () => Visit, string]>([
    ["complete a visit that starts in 16 minutes", () => V.early, "complete"],
    ["mark no-show on a visit that starts in 16 minutes", () => V.early, "no-show"],
    ["complete a visit tomorrow", () => V.pending, "complete"],
    ["mark no-show on a visit tomorrow", () => V.pending, "no-show"],
  ])("Dr. Shivam cannot yet %s: refused, nothing changes", async (_label, pick, action) => {
    const before = await snapshot();

    const res = await act({ id: pick().id, action }, { user: DR_SHIVAM });

    expect([400, 403, 409], "status " + res.status).toContain(res.status);
    expect(res.body).toEqual(anError);
    expect(await snapshot()).toEqual(before);
  });

  it("a doctor cannot reschedule a visit: 403, nothing changes", async () => {
    const before = await snapshot();

    const res = await act(
      { id: V.pending.id, action: "reschedule", slotId: FREE.shivam1.id },
      { user: DR_SHIVAM }
    );

    expect(res).toEqual({ status: 403, body: anError });
    expect(await snapshot()).toEqual(before);
  });

  it.each<[string, () => TestRequestOptions, string, () => Row]>([
    ["Dr. Akanksha cancels Dr. Shivam's visit", () => ({ user: DR_AKANKSHA }), "cancel", () => ({})],
    ["Dr. Akanksha completes Dr. Shivam's visit", () => ({ user: DR_AKANKSHA }), "complete", () => ({})],
    ["Dr. Akanksha marks no-show on Dr. Shivam's visit", () => ({ user: DR_AKANKSHA }), "no-show", () => ({})],
    ["Dr. Akanksha's web session completes Dr. Shivam's visit", () => (webSession(DR_AKANKSHA), {}), "complete", () => ({})],
    [
      "Dr. Akanksha completes Dr. Shivam's visit, claiming his doctorId and role ADMIN in the body",
      () => ({ user: DR_AKANKSHA }),
      "complete",
      () => ({ doctorId: SHIVAM.id, role: "ADMIN" }),
    ],
    ["a DOCTOR account linked to no doctor completes it", () => ({ user: DR_UNLINKED }), "complete", () => ({})],
  ])("%s: 403, nothing changes", async (_label, auth, action, extra) => {
    const before = await snapshot();

    const res = await act({ id: V.soon.id, action, ...extra() }, auth());

    expect(res).toEqual({ status: 403, body: anError });
    expect(await snapshot()).toEqual(before);
  });
});

describe("the admin acts on any visit", () => {
  it("cancel another patient's visit: 200, cancelled, slot free", async () => {
    const res = await act({ id: V.other.id, action: "cancel" }, { user: ADMIN });

    expect(res.status).toBe(200);
    expect((await appt(V.other.id))?.status).toBe("cancelled");
    expect(await slotBooked(V.other.slotId)).toBe(false);
  });

  it("reschedule a visit: 200, the visit moves, old slot free, new slot booked", async () => {
    const res = await act(
      { id: V.other.id, action: "reschedule", slotId: FREE.shivam2.id },
      { user: ADMIN }
    );

    expect(res.status).toBe(200);
    expect(await appt(V.other.id)).toMatchObject({ slotId: FREE.shivam2.id, status: "pending" });
    expect(await slotBooked(V.other.slotId)).toBe(false);
    expect(await slotBooked(FREE.shivam2.id)).toBe(true);
  });

  it.each<[string, () => Visit, string]>([
    ["complete", () => V.yesterday, "completed"],
    ["no-show", () => V.started, "no-show"],
  ])("%s a past visit: 200, the slot stays booked", async (action, pick, status) => {
    const v = pick();

    const res = await act({ id: v.id, action }, { user: ADMIN });

    expect(res.status).toBe(200);
    expect((await appt(v.id))?.status).toBe(status);
    expect(await slotBooked(v.slotId)).toBe(true);
  });

  it("the admin page's {id, status: \"confirmed\"} still confirms a pending visit; the slot stays booked", async () => {
    webSession(ADMIN);

    const res = await act({ id: V.pending.id, status: "confirmed" }, {});

    expect(res.status).toBe(200);
    expect((await appt(V.pending.id))?.status).toBe("confirmed");
    expect(await slotBooked(V.pending.slotId)).toBe(true);
  });

  it("the admin page's {id, status: \"cancelled\"} still cancels a visit and frees its slot", async () => {
    webSession(ADMIN);

    const res = await act({ id: V.pending.id, status: "cancelled" }, {});

    expect(res.status).toBe(200);
    expect((await appt(V.pending.id))?.status).toBe("cancelled");
    expect(await slotBooked(V.pending.slotId)).toBe(false);
  });

  it.each<[string, () => TestRequestOptions, () => Row]>([
    ["a patient confirms their own visit", () => ({ user: PATIENT }), () => ({ id: V.pending.id, status: "confirmed" })],
    ["a patient marks their own visit completed", () => ({ user: PATIENT }), () => ({ id: V.soon.id, status: "completed" })],
    ["a patient's web session confirms their own visit", () => (webSession(PATIENT), {}), () => ({ id: V.pending.id, status: "confirmed" })],
    ["Dr. Shivam confirms his patient's visit", () => ({ user: DR_SHIVAM }), () => ({ id: V.pending.id, status: "confirmed" })],
  ])("the {id, status} form is for the admin only: %s is refused (400 or 403), nothing changes", async (_label, auth, body) => {
    const before = await snapshot();

    const res = await act(body(), auth());

    expect([400, 403], "status " + res.status).toContain(res.status);
    expect(res.body).toEqual(anError);
    expect(await snapshot()).toEqual(before);
  });
});

describe("a visit that is cancelled, completed or no-show cannot change: 409", () => {
  const cases: Array<[string, string, string, () => TestRequestOptions]> = [];
  for (const state of ["cancelled", "completed", "noShow"] as const) {
    cases.push(
      [state, "cancel", "the admin", () => ({ user: ADMIN })],
      [state, "reschedule", "the admin", () => ({ user: ADMIN })],
      [state, "complete", "the admin", () => ({ user: ADMIN })],
      [state, "no-show", "the admin", () => ({ user: ADMIN })],
      [state, "cancel", "its patient", () => ({ user: PATIENT })],
      [state, "reschedule", "its patient", () => ({ user: PATIENT })],
      [state, "complete", "its doctor", () => ({ user: DR_SHIVAM })],
      [state, "no-show", "its doctor", () => ({ user: DR_SHIVAM })]
    );
  }

  it.each(cases)("a %s visit, %s by %s: 409, nothing changes", async (state, action, _who, auth) => {
    const v = V[state as "cancelled" | "completed" | "noShow"];
    const before = await snapshot();

    const res = await act({ id: v.id, action, slotId: FREE.shivam1.id }, auth());

    expect(res).toEqual({ status: 409, body: anError });
    expect(await snapshot()).toEqual(before);
  });
});

describe("bad requests", () => {
  it.each<[string, () => TestRequestOptions]>([
    ["the admin", () => ({ user: ADMIN })],
    ["a patient", () => ({ user: PATIENT })],
    ["a doctor", () => ({ user: DR_SHIVAM })],
  ])("an unknown appointment id, from %s: 404", async (_label, auth) => {
    const before = await snapshot();

    const res = await act({ id: "appt_missing", action: "cancel" }, auth());

    expect(res).toEqual({ status: 404, body: anError });
    expect(await snapshot()).toEqual(before);
  });

  it.each<[string, () => TestRequestOptions, () => Row]>([
    ["\"delete\", from the admin", () => ({ user: ADMIN }), () => ({ id: V.pending.id, action: "delete" })],
    ["\"approve\", from the visit's patient", () => ({ user: PATIENT }), () => ({ id: V.pending.id, action: "approve" })],
    ["an empty action, from the admin", () => ({ user: ADMIN }), () => ({ id: V.pending.id, action: "" })],
  ])("an unknown action (%s): 400, nothing changes", async (_label, auth, body) => {
    const before = await snapshot();

    const res = await act(body(), auth());

    expect(res).toEqual({ status: 400, body: anError });
    expect(await snapshot()).toEqual(before);
  });

  it.each<[string, () => unknown]>([
    ["no id", () => ({ action: "cancel" })],
    ["an id that is a number", () => ({ id: 7, action: "cancel" })],
    ["an id that is a list", () => ({ id: [V.pending.id], action: "cancel" })],
    ["an id that is an object", () => ({ id: { equals: V.pending.id }, action: "cancel" })],
    ["an action that is a number", () => ({ id: V.pending.id, action: 1 })],
    ["an action that is a list", () => ({ id: V.pending.id, action: ["cancel"] })],
    ["no action and no status", () => ({ id: V.pending.id })],
    ["a body that is a list", () => [{ id: V.pending.id, action: "cancel" }]],
    ["a body that is null", () => null],
  ])("%s: 400, nothing changes", async (_label, body) => {
    const before = await snapshot();

    const res = await act(body(), { user: PATIENT });

    expect(res).toEqual({ status: 400, body: anError });
    expect(await snapshot()).toEqual(before);
  });

  it("a body that is not JSON: 400, nothing changes", async () => {
    const before = await snapshot();

    const res = await call(
      patchAppointment,
      new Request("http://localhost:3000/api/appointments", {
        method: "PATCH",
        headers: {
          authorization: "Bearer " + makeMobileToken(PATIENT),
          "content-type": "application/json",
        },
        body: "{\"id\": \"pending\", \"action\": ",
      })
    );

    expect(res).toEqual({ status: 400, body: anError });
    expect(await snapshot()).toEqual(before);
  });

  it("no session and no token: 401 or 403, nothing changes", async () => {
    const before = await snapshot();

    const res = await act({ id: V.pending.id, action: "cancel" }, {});

    expect([401, 403], "status " + res.status).toContain(res.status);
    expect(res.body).toEqual(anError);
    expect(await snapshot()).toEqual(before);
  });
});

describe("a freed slot is really free", () => {
  it("after a patient cancels, another patient can book that slot: 201, and the cancelled visit stays in the record as cancelled", async () => {
    const cancel = await act({ id: V.pending.id, action: "cancel" }, { user: PATIENT });
    expect(cancel.status).toBe(200);

    const res = await book({ id: V.pending.slotId, doctorId: SHIVAM.id }, THIRD_PATIENT);

    expect(res).toMatchObject({
      status: 201,
      body: { slotId: V.pending.slotId, patientUserId: THIRD_PATIENT.id, status: "pending" },
    });
    expect((await appt(V.pending.id))?.status).toBe("cancelled");
    expect(await slotBooked(V.pending.slotId)).toBe(true);
  });

  it("after a patient cancels, another patient can reschedule into that slot: 200", async () => {
    const cancel = await act({ id: V.pending.id, action: "cancel" }, { user: PATIENT });
    expect(cancel.status).toBe(200);

    const res = await act(
      { id: V.other.id, action: "reschedule", slotId: V.pending.slotId },
      { user: OTHER_PATIENT }
    );

    expect(res.status).toBe(200);
    expect(await appt(V.other.id)).toMatchObject({ slotId: V.pending.slotId, status: "pending" });
    expect(await slotBooked(V.pending.slotId)).toBe(true);
    expect(await slotBooked(V.other.slotId)).toBe(false);
  });

  it("after a reschedule, another patient can book the old slot: 201", async () => {
    const move = await act(
      { id: V.pending.id, action: "reschedule", slotId: FREE.shivam1.id },
      { user: PATIENT }
    );
    expect(move.status).toBe(200);

    const res = await book({ id: V.pending.slotId, doctorId: SHIVAM.id }, THIRD_PATIENT);

    expect(res).toMatchObject({
      status: 201,
      body: { slotId: V.pending.slotId, patientUserId: THIRD_PATIENT.id },
    });
    expect(await appt(V.pending.id)).toMatchObject({ slotId: FREE.shivam1.id, status: "pending" });
  });
});

describe("requests sent at the same moment", () => {
  it("two patients reschedule to the same free slot: one gets it (200), the other gets 409 and keeps their old slot", async () => {
    const before = await snapshot();

    const [mine, theirs] = await Promise.all([
      act({ id: V.pending.id, action: "reschedule", slotId: FREE.shivam1.id }, { user: PATIENT }),
      act({ id: V.other.id, action: "reschedule", slotId: FREE.shivam1.id }, { user: OTHER_PATIENT }),
    ]);

    expect([mine.status, theirs.status].sort(), JSON.stringify([mine, theirs])).toEqual([200, 409]);
    const [winner, loser] = mine.status === 200 ? [V.pending, V.other] : [V.other, V.pending];
    expect(await appt(winner.id)).toMatchObject({ slotId: FREE.shivam1.id });
    expect(await appt(loser.id)).toEqual(before.appointments.find((a) => a.id === loser.id));
    expect(await slotBooked(loser.slotId)).toBe(true);
    expect(await slotBooked(winner.slotId)).toBe(false);
    expect(await slotBooked(FREE.shivam1.id)).toBe(true);
  });

  it("a patient reschedules into a slot while another patient books it: exactly one of them gets it", async () => {
    const [move, booking] = await Promise.all([
      act({ id: V.pending.id, action: "reschedule", slotId: FREE.shivam1.id }, { user: PATIENT }),
      book(FREE.shivam1, THIRD_PATIENT),
    ]);

    const outcome = [move.status, booking.status];
    expect(
      [JSON.stringify([200, 409]), JSON.stringify([409, 201])],
      JSON.stringify([move, booking])
    ).toContain(JSON.stringify(outcome));
    const holders = (await db.appointment.findMany({ where: { slotId: FREE.shivam1.id } })).map((a) => a.id);
    if (move.status === 200) {
      expect(holders).toEqual([V.pending.id]);
      expect(await slotBooked(V.pending.slotId)).toBe(false);
    } else {
      expect(holders).toEqual([booking.body.id]);
      expect(await appt(V.pending.id)).toMatchObject({ slotId: V.pending.slotId, status: "pending" });
      expect(await slotBooked(V.pending.slotId)).toBe(true);
    }
  });

  it("the same cancel sent twice (a double tap): one 200, one 409", async () => {
    const results = await Promise.all([
      act({ id: V.pending.id, action: "cancel" }, { user: PATIENT }),
      act({ id: V.pending.id, action: "cancel" }, { user: PATIENT }),
    ]);

    expect(results.map((r) => r.status).sort(), JSON.stringify(results)).toEqual([200, 409]);
    expect((await appt(V.pending.id))?.status).toBe("cancelled");
    expect(await slotBooked(V.pending.slotId)).toBe(false);
  });

  it("a patient cancels and reschedules the same visit at once (two devices): no visit is left cancelled on a booked slot", async () => {
    const [cancel, move] = await Promise.all([
      act({ id: V.pending.id, action: "cancel" }, { user: PATIENT }),
      act({ id: V.pending.id, action: "reschedule", slotId: FREE.shivam1.id }, { user: PATIENT }),
    ]);

    const after = await appt(V.pending.id);
    expect([200, 409], JSON.stringify([cancel, move])).toContain(cancel.status);
    expect([200, 409], JSON.stringify([cancel, move])).toContain(move.status);
    if (cancel.status === 200) {
      expect(after?.status).toBe("cancelled");
      expect(await slotBooked(V.pending.slotId)).toBe(false);
      expect(await slotBooked(FREE.shivam1.id)).toBe(false);
    } else {
      expect(move.status).toBe(200);
      expect(after).toMatchObject({ status: "pending", slotId: FREE.shivam1.id });
    }
  });

  it("the patient cancels while the doctor marks the visit done: one 200, one 409, and the slot matches the winner", async () => {
    const [cancel, done] = await Promise.all([
      act({ id: V.soon.id, action: "cancel" }, { user: PATIENT }),
      act({ id: V.soon.id, action: "complete" }, { user: DR_SHIVAM }),
    ]);

    expect([cancel.status, done.status].sort(), JSON.stringify([cancel, done])).toEqual([200, 409]);
    if (cancel.status === 200) {
      expect((await appt(V.soon.id))?.status).toBe("cancelled");
      expect(await slotBooked(V.soon.slotId)).toBe(false);
    } else {
      expect((await appt(V.soon.id))?.status).toBe("completed");
      expect(await slotBooked(V.soon.slotId)).toBe(true);
    }
  });

  it("the doctor taps done and no-show at once: one 200, one 409", async () => {
    const [done, noShow] = await Promise.all([
      act({ id: V.soon.id, action: "complete" }, { user: DR_SHIVAM }),
      act({ id: V.soon.id, action: "no-show" }, { user: DR_SHIVAM }),
    ]);

    expect([done.status, noShow.status].sort(), JSON.stringify([done, noShow])).toEqual([200, 409]);
    expect((await appt(V.soon.id))?.status).toBe(done.status === 200 ? "completed" : "no-show");
  });
});
