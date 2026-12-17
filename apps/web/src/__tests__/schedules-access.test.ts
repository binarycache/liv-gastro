import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DELETE as schedulesDELETE,
  GET as schedulesGET,
  POST as schedulesPOST,
} from "@/app/api/schedules/route";
import { GET as appointmentsGET } from "@/app/api/appointments/route";
import type { MobileUser } from "@/lib/mobile-auth";
import { db, resetFakeDb, type Row } from "./fake-db";
import {
  defaultTestUser,
  makeRequest,
  mockServerSession,
  type TestRequestOptions,
} from "./helpers";

// Row s1.c4: a doctor manages their own slots from the app (mobile Bearer
// token or web session), past and malformed slots are refused, patients see
// only future free slots in order, and a doctor's appointment list is sorted
// by slot time. The routes run against the in-memory fake of the Prisma
// client; the store and the route logic are the real ones.
vi.mock("@/lib/prisma", () => import("./fake-db"));

type Handler = (req: Request) => Promise<Response>;
const getSchedules = schedulesGET as unknown as Handler;
const postSchedules = schedulesPOST as unknown as Handler;
const deleteSchedule = schedulesDELETE as unknown as Handler;
const getAppointments = appointmentsGET as unknown as Handler;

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

function addSlot(body: unknown, auth: TestRequestOptions) {
  return call(
    postSchedules,
    makeRequest("/api/schedules", { method: "POST", body, ...auth })
  );
}

function removeSlot(id: string | null, auth: TestRequestOptions) {
  const path = id === null ? "/api/schedules" : "/api/schedules?id=" + encodeURIComponent(id);
  return call(deleteSchedule, makeRequest(path, { method: "DELETE", ...auth }));
}

/** Every stored slot as "doctorId date time booked", sorted. */
async function storedSlots(): Promise<string[]> {
  const rows = await db.scheduleSlot.findMany();
  return rows.map((s) => [s.doctorId, s.date, s.time, String(s.booked)].join(" ")).sort();
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  resetFakeDb();
  await db.doctor.create({ data: SHIVAM });
  await db.doctor.create({ data: AKANKSHA });
  for (const user of [PATIENT, ADMIN, DR_SHIVAM, DR_AKANKSHA, DR_UNLINKED]) {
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
});

afterEach(() => {
  vi.useRealTimers();
});

describe("POST /api/schedules: a doctor adds slots to their own schedule", () => {
  it("Dr. Shivam's mobile token adds a slot to his own schedule: 201, stored free", async () => {
    const res = await addSlot(
      { doctorId: SHIVAM.id, date: "2031-03-11", time: "18:00" },
      { user: DR_SHIVAM }
    );

    expect(res).toMatchObject({
      status: 201,
      body: { doctorId: SHIVAM.id, date: "2031-03-11", time: "18:00", booked: false },
    });
    expect(await storedSlots()).toEqual(["doc_shivam 2031-03-11 18:00 false"]);
  });

  it("Dr. Shivam's web session adds a slot to his own schedule (the website keeps working)", async () => {
    webSession(DR_SHIVAM);

    const res = await addSlot({ doctorId: SHIVAM.id, date: "2031-03-11", time: "18:00" }, {});

    expect(res).toMatchObject({
      status: 201,
      body: { doctorId: SHIVAM.id, date: "2031-03-11", time: "18:00", booked: false },
    });
    expect(await storedSlots()).toEqual(["doc_shivam 2031-03-11 18:00 false"]);
  });

  it("an ADMIN mobile token adds a slot to any doctor's schedule", async () => {
    const res = await addSlot(
      { doctorId: AKANKSHA.id, date: "2031-03-12", time: "10:30" },
      { user: ADMIN }
    );

    expect(res).toMatchObject({
      status: 201,
      body: { doctorId: AKANKSHA.id, date: "2031-03-12", time: "10:30", booked: false },
    });
    expect(await storedSlots()).toEqual(["doc_akanksha 2031-03-12 10:30 false"]);
  });

  it("a slot one minute from now (11:31 in Lucknow) can be added", async () => {
    const res = await addSlot(
      { doctorId: SHIVAM.id, date: "2031-03-10", time: "11:31" },
      { user: DR_SHIVAM }
    );

    expect(res.status).toBe(201);
    expect(await storedSlots()).toEqual(["doc_shivam 2031-03-10 11:31 false"]);
  });

  it.each<[string, () => TestRequestOptions, Row]>([
    [
      "Dr. Akanksha's token, for Dr. Shivam's schedule",
      () => ({ user: DR_AKANKSHA }),
      { doctorId: SHIVAM.id, date: "2031-03-11", time: "18:00" },
    ],
    [
      "Dr. Akanksha's web session, for Dr. Shivam's schedule",
      () => (webSession(DR_AKANKSHA), {}),
      { doctorId: SHIVAM.id, date: "2031-03-11", time: "18:00" },
    ],
    [
      "Dr. Akanksha's token, for Dr. Shivam's schedule, with role ADMIN and his doctorId claimed in the body",
      () => ({ user: DR_AKANKSHA }),
      { doctorId: SHIVAM.id, date: "2031-03-11", time: "18:00", role: "ADMIN", userDoctorId: SHIVAM.id },
    ],
    [
      "a DOCTOR account linked to no doctor",
      () => ({ user: DR_UNLINKED }),
      { doctorId: SHIVAM.id, date: "2031-03-11", time: "18:00" },
    ],
    [
      "a PATIENT token",
      () => ({ user: PATIENT }),
      { doctorId: SHIVAM.id, date: "2031-03-11", time: "18:00" },
    ],
    [
      "a PATIENT token claiming role ADMIN in the body",
      () => ({ user: PATIENT }),
      { doctorId: SHIVAM.id, date: "2031-03-11", time: "18:00", role: "ADMIN" },
    ],
  ])("refused for %s: 403, nothing stored", async (_label, auth, body) => {
    const res = await addSlot(body, auth());

    expect(res).toEqual({ status: 403, body: anError });
    expect(await storedSlots()).toEqual([]);
  });

  it("refused with no session and no token: 401 or 403, nothing stored", async () => {
    const res = await addSlot({ doctorId: SHIVAM.id, date: "2031-03-11", time: "18:00" }, {});

    expect([401, 403], "status " + res.status).toContain(res.status);
    expect(res.body).toEqual(anError);
    expect(await storedSlots()).toEqual([]);
  });

  it("a token signed with another secret is refused: 401 or 403, nothing stored", async () => {
    const [payload] = makeRequest("/x", { user: DR_SHIVAM })
      .headers.get("authorization")!
      .replace(/^Bearer /, "")
      .split(".");
    const res = await addSlot(
      { doctorId: SHIVAM.id, date: "2031-03-11", time: "18:00" },
      { token: payload + ".bm90LXRoZS1zaWduYXR1cmU" }
    );

    expect([401, 403], "status " + res.status).toContain(res.status);
    expect(await storedSlots()).toEqual([]);
  });

  // The ADMIN web session is accepted today, so each case below fails only
  // because the past or malformed slot is stored.
  it.each([
    ["earlier today (11:00 in Lucknow; now is 11:30)", "2031-03-10", "11:00"],
    ["one minute ago (11:29)", "2031-03-10", "11:29"],
    ["08:30 today, past in Lucknow although 08:30 UTC is still ahead", "2031-03-10", "08:30"],
    ["yesterday", "2031-03-09", "19:00"],
    ["last year", "2030-03-11", "18:00"],
  ])("a slot in the past (%s): 400, nothing stored", async (_label, date, time) => {
    webSession(ADMIN);

    const res = await addSlot({ doctorId: SHIVAM.id, date, time }, {});

    expect(res).toEqual({ status: 400, body: anError });
    expect(await storedSlots()).toEqual([]);
  });

  it("a slot in the past from Dr. Shivam's own token: 400, nothing stored", async () => {
    const res = await addSlot(
      { doctorId: SHIVAM.id, date: "2031-03-10", time: "11:00" },
      { user: DR_SHIVAM }
    );

    expect(res).toEqual({ status: 400, body: anError });
    expect(await storedSlots()).toEqual([]);
  });

  it.each<[string, unknown, unknown]>([
    ["date without zero padding", "2031-3-11", "18:00"],
    ["date as DD-MM-YYYY", "11-03-2031", "18:00"],
    ["date with slashes", "2031/03/11", "18:00"],
    ["date as a word", "tomorrow", "18:00"],
    ["date with a time part", "2031-03-11T18:00:00Z", "18:00"],
    ["date as a number", 20310311, "18:00"],
    ["date as an object", { y: 2031, m: 3, d: 11 }, "18:00"],
    ["time with am/pm", "2031-03-11", "6pm"],
    ["time without a colon", "2031-03-11", "1800"],
    ["time with a dot", "2031-03-11", "18.00"],
    ["time without a leading zero", "2031-03-11", "8:00"],
    ["time with seconds", "2031-03-11", "18:00:00"],
    ["time as a number", "2031-03-11", 1800],
    ["time as a list", "2031-03-11", ["18:00"]],
  ])("a malformed date or time (%s): 400, nothing stored", async (_label, date, time) => {
    webSession(ADMIN);

    const res = await addSlot({ doctorId: SHIVAM.id, date, time }, {});

    expect(res).toEqual({ status: 400, body: anError });
    expect(await storedSlots()).toEqual([]);
  });

  it.each([
    ["30 February", "2031-02-30", "18:00"],
    ["month 13", "2031-13-01", "18:00"],
    ["day 32", "2031-03-32", "18:00"],
    ["hour 25", "2031-03-11", "25:00"],
    ["minute 60", "2031-03-11", "18:60"],
  ])("a date or time that does not exist (%s): 400, nothing stored", async (_label, date, time) => {
    webSession(ADMIN);

    const res = await addSlot({ doctorId: SHIVAM.id, date, time }, {});

    expect(res).toEqual({ status: 400, body: anError });
    expect(await storedSlots()).toEqual([]);
  });

  it("doctorId that is not a string, from an ADMIN: 400, nothing stored", async () => {
    webSession(ADMIN);

    const res = await addSlot({ doctorId: [SHIVAM.id], date: "2031-03-11", time: "18:00" }, {});

    expect(res).toEqual({ status: 400, body: anError });
    expect(await storedSlots()).toEqual([]);
  });

  it("Dr. Shivam's token adds several of his own slots at once (the app's quick times): 201 with the count, all stored free", async () => {
    const items = ["10:00", "10:30", "11:00"].map((time) => ({
      doctorId: SHIVAM.id,
      date: "2031-03-11",
      time,
    }));

    const res = await addSlot({ items }, { user: DR_SHIVAM });

    expect(res).toEqual({ status: 201, body: { created: 3 } });
    expect(await storedSlots()).toEqual([
      "doc_shivam 2031-03-11 10:00 false",
      "doc_shivam 2031-03-11 10:30 false",
      "doc_shivam 2031-03-11 11:00 false",
    ]);
  });

  it("a bulk add never stores a slot of another doctor", async () => {
    const res = await addSlot(
      {
        items: [
          { doctorId: SHIVAM.id, date: "2031-03-11", time: "10:00" },
          { doctorId: AKANKSHA.id, date: "2031-03-11", time: "10:00" },
        ],
      },
      { user: DR_AKANKSHA }
    );

    const stored = await storedSlots();
    expect(stored.filter((s) => s.startsWith("doc_shivam "))).toEqual([]);
    if (res.status === 201) {
      expect(stored).toEqual(["doc_akanksha 2031-03-11 10:00 false"]);
    } else {
      expect(res).toEqual({ status: 403, body: anError });
      expect(stored).toEqual([]);
    }
  });

  it("a bulk add of only another doctor's slots: 403, nothing stored", async () => {
    const res = await addSlot(
      { items: [{ doctorId: SHIVAM.id, date: "2031-03-11", time: "10:00" }] },
      { user: DR_AKANKSHA }
    );

    expect(res).toEqual({ status: 403, body: anError });
    expect(await storedSlots()).toEqual([]);
  });

  // Whether the whole request is refused (400) or only the bad items are
  // skipped (201) is not settled; either way the bad items are never stored.
  it("a bulk add never stores a past or malformed slot", async () => {
    webSession(ADMIN);

    const res = await addSlot(
      {
        items: [
          { doctorId: SHIVAM.id, date: "2031-03-11", time: "10:00" },
          { doctorId: SHIVAM.id, date: "2031-03-10", time: "11:00" },
          { doctorId: SHIVAM.id, date: "2031-03-09", time: "19:00" },
          { doctorId: SHIVAM.id, date: "2031-03-11", time: "6pm" },
          { doctorId: SHIVAM.id, date: "11-03-2031", time: "10:30" },
        ],
      },
      {}
    );

    const stored = await storedSlots();
    if (res.status === 400) {
      expect(res.body).toEqual(anError);
      expect(stored).toEqual([]);
    } else {
      expect(res).toEqual({ status: 201, body: { created: 1 } });
      expect(stored).toEqual(["doc_shivam 2031-03-11 10:00 false"]);
    }
  });
});

describe("GET /api/schedules?doctorId=..&available=1: the free slots a patient can still book", () => {
  // Ids and insertion order follow neither the date nor the time.
  const SLOTS = [
    { id: "slot_a", doctorId: SHIVAM.id, date: "2031-03-20", time: "08:00", booked: false },
    { id: "slot_q", doctorId: SHIVAM.id, date: "2031-03-10", time: "11:31", booked: false },
    { id: "slot_past_yesterday", doctorId: SHIVAM.id, date: "2031-03-09", time: "19:00", booked: false },
    { id: "slot_b", doctorId: SHIVAM.id, date: "2031-03-11", time: "18:00", booked: false },
    { id: "slot_past_1129", doctorId: SHIVAM.id, date: "2031-03-10", time: "11:29", booked: false },
    { id: "slot_z", doctorId: SHIVAM.id, date: "2031-03-12", time: "10:00", booked: false },
    { id: "slot_past_0830", doctorId: SHIVAM.id, date: "2031-03-10", time: "08:30", booked: false },
    { id: "slot_k", doctorId: SHIVAM.id, date: "2031-03-11", time: "09:00", booked: false },
    { id: "slot_booked", doctorId: SHIVAM.id, date: "2031-03-10", time: "12:00", booked: true },
    { id: "slot_akanksha", doctorId: AKANKSHA.id, date: "2031-03-11", time: "18:00", booked: false },
  ];

  beforeEach(async () => {
    for (const slot of SLOTS) await db.scheduleSlot.create({ data: slot });
  });

  it("leaves out past and booked slots and sorts by date, then time, without signing in", async () => {
    const res = await call(
      getSchedules,
      makeRequest("/api/schedules?doctorId=" + SHIVAM.id + "&available=1")
    );

    expect(res.status).toBe(200);
    expect(res.body.map((s: Row) => s.id)).toEqual([
      "slot_q",
      "slot_k",
      "slot_b",
      "slot_z",
      "slot_a",
    ]);
    const byId = new Map(SLOTS.map((s) => [s.id, s]));
    for (const s of res.body) expect(s).toMatchObject(byId.get(s.id)!);
  });

  it("without available=1 a doctor's schedule still lists every slot of that doctor, past and booked included", async () => {
    const res = await call(getSchedules, makeRequest("/api/schedules?doctorId=" + SHIVAM.id));

    expect(res.status).toBe(200);
    expect(res.body.map((s: Row) => s.id).sort()).toEqual(
      SLOTS.filter((s) => s.doctorId === SHIVAM.id).map((s) => s.id).sort()
    );
  });
});

describe("DELETE /api/schedules?id=..: a doctor removes their own free slots", () => {
  beforeEach(async () => {
    await db.scheduleSlot.create({
      data: { id: "slot_shivam_free", doctorId: SHIVAM.id, date: "2031-03-11", time: "18:00", booked: false },
    });
    await db.scheduleSlot.create({
      data: { id: "slot_shivam_booked", doctorId: SHIVAM.id, date: "2031-03-11", time: "18:30", booked: true },
    });
    await db.scheduleSlot.create({
      data: { id: "slot_akanksha_free", doctorId: AKANKSHA.id, date: "2031-03-11", time: "18:00", booked: false },
    });
    await db.appointment.create({
      data: {
        id: "appt_on_booked",
        doctorId: SHIVAM.id,
        slotId: "slot_shivam_booked",
        patientUserId: PATIENT.id,
        patientName: PATIENT.name,
        patientEmail: PATIENT.email,
        patientPhone: "9000000001",
      },
    });
  });

  async function slotIds(): Promise<string[]> {
    return (await db.scheduleSlot.findMany()).map((s) => s.id).sort();
  }

  it("Dr. Shivam's mobile token removes his own free slot: 200, only that slot is gone", async () => {
    const res = await removeSlot("slot_shivam_free", { user: DR_SHIVAM });

    expect(res.status).toBe(200);
    expect(await slotIds()).toEqual(["slot_akanksha_free", "slot_shivam_booked"]);
  });

  it("Dr. Shivam's web session removes his own free slot (the website keeps working)", async () => {
    webSession(DR_SHIVAM);

    const res = await removeSlot("slot_shivam_free", {});

    expect(res.status).toBe(200);
    expect(await slotIds()).toEqual(["slot_akanksha_free", "slot_shivam_booked"]);
  });

  it("an ADMIN mobile token removes any doctor's free slot", async () => {
    const res = await removeSlot("slot_akanksha_free", { user: ADMIN });

    expect(res.status).toBe(200);
    expect(await slotIds()).toEqual(["slot_shivam_booked", "slot_shivam_free"]);
  });

  it.each<[string, () => TestRequestOptions]>([
    ["Dr. Akanksha's token", () => ({ user: DR_AKANKSHA })],
    ["Dr. Akanksha's web session", () => (webSession(DR_AKANKSHA), {})],
    ["a DOCTOR account linked to no doctor", () => ({ user: DR_UNLINKED })],
    ["a PATIENT token", () => ({ user: PATIENT })],
  ])("%s cannot remove Dr. Shivam's free slot: 403, the slot stays", async (_label, auth) => {
    const res = await removeSlot("slot_shivam_free", auth());

    expect(res).toEqual({ status: 403, body: anError });
    expect(await slotIds()).toEqual(["slot_akanksha_free", "slot_shivam_booked", "slot_shivam_free"]);
  });

  it("no session and no token: 401 or 403, the slot stays", async () => {
    const res = await removeSlot("slot_shivam_free", {});

    expect([401, 403], "status " + res.status).toContain(res.status);
    expect(await slotIds()).toEqual(["slot_akanksha_free", "slot_shivam_booked", "slot_shivam_free"]);
  });

  it("Dr. Shivam's token cannot remove his own booked slot: 400, the slot and its appointment stay", async () => {
    const res = await removeSlot("slot_shivam_booked", { user: DR_SHIVAM });

    expect(res).toEqual({ status: 400, body: anError });
    expect(await slotIds()).toEqual(["slot_akanksha_free", "slot_shivam_booked", "slot_shivam_free"]);
    const appt = await db.appointment.findUnique({ where: { id: "appt_on_booked" } });
    expect(appt).toMatchObject({ slotId: "slot_shivam_booked", status: "pending" });
  });

  it("an unknown slot id: 404", async () => {
    const res = await removeSlot("slot_missing", { user: DR_SHIVAM });

    expect(res).toEqual({ status: 404, body: anError });
    expect(await slotIds()).toEqual(["slot_akanksha_free", "slot_shivam_booked", "slot_shivam_free"]);
  });

  it("no id: 400", async () => {
    const res = await removeSlot(null, { user: DR_SHIVAM });

    expect(res).toEqual({ status: 400, body: anError });
    expect(await slotIds()).toEqual(["slot_akanksha_free", "slot_shivam_booked", "slot_shivam_free"]);
  });
});

describe("GET /api/appointments for a DOCTOR: their own visits in slot order, with the slot's date and time and the mode", () => {
  /** The slot date and time on an appointment item, nested (slot.date) or flat (date). */
  function when(item: Row): string {
    return (item.slot?.date ?? item.date) + " " + (item.slot?.time ?? item.time);
  }

  // Created in an order that is neither the slot time nor the id order.
  const VISITS = [
    { id: "appt_1", doctorId: SHIVAM.id, date: "2031-03-12", time: "10:00", mode: "video", status: "confirmed" },
    { id: "appt_9", doctorId: AKANKSHA.id, date: "2031-03-11", time: "18:00", mode: "clinic", status: "pending" },
    { id: "appt_2", doctorId: SHIVAM.id, date: "2031-03-11", time: "18:00", mode: "clinic", status: "pending" },
    { id: "appt_3", doctorId: SHIVAM.id, date: "2031-03-09", time: "19:00", mode: "clinic", status: "completed" },
    { id: "appt_4", doctorId: SHIVAM.id, date: "2031-03-11", time: "09:00", mode: "video", status: "pending" },
  ];

  beforeEach(async () => {
    for (const v of VISITS) {
      const slotId = "slot_for_" + v.id;
      await db.scheduleSlot.create({
        data: { id: slotId, doctorId: v.doctorId, date: v.date, time: v.time, booked: true },
      });
      await db.appointment.create({
        data: {
          id: v.id,
          doctorId: v.doctorId,
          slotId,
          patientUserId: PATIENT.id,
          patientName: PATIENT.name,
          patientEmail: PATIENT.email,
          patientPhone: "9000000001",
          reason: "Visit " + v.id,
          mode: v.mode,
          status: v.status,
          consentAt: v.mode === "video" ? NOW : null,
        },
      });
    }
  });

  it("Dr. Shivam's token gets only his visits, earliest slot first, each with date, time and mode", async () => {
    const res = await call(getAppointments, makeRequest("/api/appointments", { user: DR_SHIVAM }));

    expect(res.status).toBe(200);
    expect(res.body.map((a: Row) => [a.id, when(a), a.mode, a.status])).toEqual([
      ["appt_3", "2031-03-09 19:00", "clinic", "completed"],
      ["appt_4", "2031-03-11 09:00", "video", "pending"],
      ["appt_2", "2031-03-11 18:00", "clinic", "pending"],
      ["appt_1", "2031-03-12 10:00", "video", "confirmed"],
    ]);
    for (const a of res.body) expect(a.doctorId).toBe(SHIVAM.id);
  });

  it("Dr. Akanksha's web session gets only her visit", async () => {
    webSession(DR_AKANKSHA);

    const res = await call(getAppointments, makeRequest("/api/appointments"));

    expect(res.status).toBe(200);
    expect(res.body.map((a: Row) => [a.id, when(a), a.mode])).toEqual([
      ["appt_9", "2031-03-11 18:00", "clinic"],
    ]);
  });

  it("a DOCTOR account linked to no doctor sees no one's visits: 403", async () => {
    const res = await call(getAppointments, makeRequest("/api/appointments", { user: DR_UNLINKED }));

    expect(res).toEqual({ status: 403, body: anError });
  });
});
