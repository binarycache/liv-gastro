import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/appointments/route";
import type { MobileUser } from "@/lib/mobile-auth";
import { db, resetFakeDb, type FakeModel, type Row } from "./fake-db";
import {
  defaultTestUser,
  makeRequest,
  mockServerSession,
  type TestRequestOptions,
} from "./helpers";

// Row s1.c3: booking says clinic visit or video consult, for a section, and
// is race-safe. The route runs against the in-memory fake of the Prisma
// client; the store and the route logic are the real ones.
vi.mock("@/lib/prisma", () => import("./fake-db"));

type Handler = (req: Request) => Promise<Response>;
const postAppointment = POST as unknown as Handler;

/** apps/web/src/lib/slot-time.ts, a module this row adds. */
async function slotTime() {
  return import("@/lib/slot-time");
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

/**
 * A model of the fake client. The Department and DoctorDepartment models are
 * added to schema.prisma by this row; until then this names what is missing.
 */
function model(key: string): FakeModel {
  const m = (db as Record<string, FakeModel | undefined>)[key];
  if (!m) {
    throw new Error(
      "fake-db has no " + key + " model: apps/web/prisma/schema.prisma does not define it yet"
    );
  }
  return m;
}

// Monday 10 March 2031, 06:00 UTC, which is 11:30 in Lucknow (UTC+05:30).
const NOW = new Date("2031-03-10T06:00:00.000Z");

describe("slot-time: slot dates and times are clinic time in Lucknow (Asia/Kolkata, UTC+05:30)", () => {
  // Node applies a TZ change at once; put the original zone back afterwards.
  const originalTz =
    process.env.TZ ?? Intl.DateTimeFormat().resolvedOptions().timeZone;

  afterEach(() => {
    process.env.TZ = originalTz;
    vi.useRealTimers();
  });

  it.each([
    ["UTC", 0],
    ["Pacific/Honolulu", 600],
    ["Asia/Kolkata", -330],
  ])("slotStart reads 10:00 on 2031-03-10 as 04:30 UTC when the server runs in %s", async (tz, offsetMinutes) => {
    process.env.TZ = tz;
    // The switch took effect, so the result below cannot come from the zone.
    expect(new Date(Date.UTC(2031, 2, 10, 12)).getTimezoneOffset()).toBe(offsetMinutes);
    const { slotStart } = await slotTime();

    expect(slotStart("2031-03-10", "10:00").toISOString()).toBe("2031-03-10T04:30:00.000Z");
  });

  it("slotStart moves early-morning slots to the previous UTC day, across a year end too", async () => {
    process.env.TZ = "UTC";
    const { slotStart } = await slotTime();

    expect(slotStart("2031-03-10", "02:00").toISOString()).toBe("2031-03-09T20:30:00.000Z");
    expect(slotStart("2031-01-01", "05:00").toISOString()).toBe("2030-12-31T23:30:00.000Z");
    expect(slotStart("2031-03-10", "18:30").toISOString()).toBe("2031-03-10T13:00:00.000Z");
  });

  it("isPast compares the slot's Lucknow time with now", async () => {
    process.env.TZ = "UTC";
    const { isPast } = await slotTime();

    // Now is 11:30 in Lucknow.
    expect(isPast("2031-03-10", "11:29", NOW)).toBe(true);
    expect(isPast("2031-03-10", "11:31", NOW)).toBe(false);
    // 08:30 in Lucknow is past, although 08:30 UTC is still ahead.
    expect(isPast("2031-03-10", "08:30", NOW)).toBe(true);
    expect(isPast("2031-03-09", "23:59", NOW)).toBe(true);
    expect(isPast("2031-03-11", "00:00", NOW)).toBe(false);
  });

  it("isPast uses the current time when now is not given", async () => {
    process.env.TZ = "UTC";
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
    const { isPast } = await slotTime();

    expect(isPast("2031-03-10", "11:29")).toBe(true);
    expect(isPast("2031-03-10", "11:31")).toBe(false);
  });
});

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
const DOCTOR_USER: MobileUser = {
  id: "doctor_user_shivam",
  email: "shivam@example.com",
  name: "Dr. Shivam Bajpai",
  role: "DOCTOR",
  doctorId: "doc_shivam",
};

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

type Slot = { id: string; doctorId: string; date: string; time: string };

// Times are Lucknow clinic time; now is 11:30 on 2031-03-10.
const SLOT = {
  shivamTomorrow: { id: "slot_shivam_0311_1800", doctorId: SHIVAM.id, date: "2031-03-11", time: "18:00" },
  akankshaTomorrow: { id: "slot_akanksha_0311_1800", doctorId: AKANKSHA.id, date: "2031-03-11", time: "18:00" },
  shivamToday1200: { id: "slot_shivam_0310_1200", doctorId: SHIVAM.id, date: "2031-03-10", time: "12:00" },
  shivamToday1100: { id: "slot_shivam_0310_1100", doctorId: SHIVAM.id, date: "2031-03-10", time: "11:00" },
  shivamToday0830: { id: "slot_shivam_0310_0830", doctorId: SHIVAM.id, date: "2031-03-10", time: "08:30" },
  shivamYesterday: { id: "slot_shivam_0309_1900", doctorId: SHIVAM.id, date: "2031-03-09", time: "19:00" },
} satisfies Record<string, Slot>;

/** The three sections and their doctors (the table in the row's packet). */
async function seedSections() {
  const sections = [
    { id: "diabetes", name: "Diabetes Care", shortName: "Diabetes", sortOrder: 0 },
    { id: "gastro-liver", name: "Gastroenterology & Hepatology", shortName: "Gastro & Liver", sortOrder: 1 },
    { id: "general-physician", name: "General Medicine", shortName: "General Physician", sortOrder: 2 },
  ];
  for (const s of sections) {
    await model("department").create({
      data: { ...s, tagline: s.name + " in Lucknow", conditions: [s.shortName] },
    });
  }
  for (const [doctorId, departmentId] of [
    [AKANKSHA.id, "diabetes"],
    [SHIVAM.id, "gastro-liver"],
    [AKANKSHA.id, "general-physician"],
  ]) {
    await model("doctorDepartment").create({ data: { doctorId, departmentId } });
  }
}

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

/** The body the website's booking form sends today. */
function websiteBody(slot: Slot): Row {
  return {
    doctorId: slot.doctorId,
    slotId: slot.id,
    patientPhone: "9000000001",
    reason: "Acidity after meals",
  };
}

/** POST /api/appointments; a patient's mobile token unless auth says otherwise. */
function book(body: unknown, auth: TestRequestOptions = { user: PATIENT }) {
  return call(
    postAppointment,
    makeRequest("/api/appointments", { method: "POST", body, ...auth })
  );
}

async function slotBooked(id: string): Promise<boolean | undefined> {
  return (await db.scheduleSlot.findUnique({ where: { id } }))?.booked;
}

describe("POST /api/appointments: clinic visit or video consult, for a section", () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
    resetFakeDb();
    await db.doctor.create({ data: SHIVAM });
    await db.doctor.create({ data: AKANKSHA });
    for (const user of [PATIENT, OTHER_PATIENT, THIRD_PATIENT, ADMIN, DOCTOR_USER]) {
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
    for (const slot of Object.values(SLOT)) {
      await db.scheduleSlot.create({ data: { ...slot, booked: false } });
    }
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("the website's booking (no mode, no section) still books, as a clinic visit", async () => {
    webSession(PATIENT);

    const res = await call(
      postAppointment,
      makeRequest("/api/appointments", {
        method: "POST",
        body: websiteBody(SLOT.shivamTomorrow),
      })
    );

    expect(res).toMatchObject({
      status: 201,
      body: {
        doctorId: SHIVAM.id,
        slotId: SLOT.shivamTomorrow.id,
        patientUserId: PATIENT.id,
        patientName: "Test Patient",
        patientEmail: "patient@example.com",
        patientPhone: "9000000001",
        reason: "Acidity after meals",
        status: "pending",
        mode: "clinic",
        departmentId: null,
      },
    });
    const stored = await db.appointment.findMany();
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({
      id: res.body.id,
      slotId: SLOT.shivamTomorrow.id,
      patientUserId: PATIENT.id,
      mode: "clinic",
      departmentId: null,
      consentAt: null,
    });
    expect(await slotBooked(SLOT.shivamTomorrow.id)).toBe(true);
  });

  it("a video consult in Gastro & Liver with the patient's consent: stored with the mode, the section and the consent time", async () => {
    await seedSections();

    const res = await book({
      doctorId: SHIVAM.id,
      slotId: SLOT.shivamTomorrow.id,
      departmentId: "gastro-liver",
      mode: "video",
      consent: true,
      patientPhone: "9000000001",
      reason: "Fatty liver follow-up",
    });

    expect(res).toMatchObject({
      status: 201,
      body: {
        doctorId: SHIVAM.id,
        slotId: SLOT.shivamTomorrow.id,
        patientUserId: PATIENT.id,
        reason: "Fatty liver follow-up",
        status: "pending",
        mode: "video",
        departmentId: "gastro-liver",
      },
    });
    const stored = await db.appointment.findMany();
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({
      id: res.body.id,
      mode: "video",
      departmentId: "gastro-liver",
      consentAt: NOW,
    });
    expect(await slotBooked(SLOT.shivamTomorrow.id)).toBe(true);
  });

  it.each([
    ["diabetes", "akankshaTomorrow"],
    ["gastro-liver", "shivamTomorrow"],
    ["general-physician", "akankshaTomorrow"],
  ] as const)("a clinic visit in %s with that section's doctor is booked with the section", async (departmentId, slotName) => {
    await seedSections();
    const slot = SLOT[slotName];

    const res = await book({ ...websiteBody(slot), departmentId, mode: "clinic" });

    expect(res).toMatchObject({
      status: 201,
      body: { doctorId: slot.doctorId, slotId: slot.id, mode: "clinic", departmentId },
    });
    const stored = await db.appointment.findMany();
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({
      id: res.body.id,
      mode: "clinic",
      departmentId,
      consentAt: null,
    });
  });

  it("a slot later today (12:00 in Lucknow, 30 minutes from now) can be booked", async () => {
    const res = await book({ ...websiteBody(SLOT.shivamToday1200), mode: "video", consent: true });

    expect(res).toMatchObject({
      status: 201,
      body: { slotId: SLOT.shivamToday1200.id, mode: "video", departmentId: null },
    });
    expect(await slotBooked(SLOT.shivamToday1200.id)).toBe(true);
  });

  it.each<[string, boolean, () => Row]>([
    ['mode is neither clinic nor video ("phone")', false, () => ({ ...websiteBody(SLOT.shivamTomorrow), mode: "phone" })],
    ["a video consult without consent", false, () => ({ ...websiteBody(SLOT.shivamTomorrow), mode: "video" })],
    ["a video consult with consent: false", false, () => ({ ...websiteBody(SLOT.shivamTomorrow), mode: "video", consent: false })],
    ["Dr. Shivam booked under Diabetes, a section he is not in", true, () => ({ ...websiteBody(SLOT.shivamTomorrow), departmentId: "diabetes" })],
    ["Dr. Akanksha booked under Gastro & Liver, a section she is not in", true, () => ({ ...websiteBody(SLOT.akankshaTomorrow), departmentId: "gastro-liver" })],
    ["a section that does not exist", true, () => ({ ...websiteBody(SLOT.shivamTomorrow), departmentId: "cardiology" })],
    ["Dr. Akanksha's slot sent with Dr. Shivam's doctorId", false, () => ({ ...websiteBody(SLOT.akankshaTomorrow), doctorId: SHIVAM.id })],
    ["Dr. Shivam's slot sent with an unknown doctorId", false, () => ({ ...websiteBody(SLOT.shivamTomorrow), doctorId: "doc_nobody" })],
    ["a slot earlier today (11:00 in Lucknow; now is 11:30)", false, () => websiteBody(SLOT.shivamToday1100)],
    ["a slot at 08:30 today, past in Lucknow although 08:30 UTC is still ahead", false, () => websiteBody(SLOT.shivamToday0830)],
    ["a slot yesterday", false, () => websiteBody(SLOT.shivamYesterday)],
    ["a video consult with consent in a past slot", false, () => ({ ...websiteBody(SLOT.shivamToday1100), mode: "video", consent: true })],
  ])("%s: 400 with an error, nothing stored and the slot stays free", async (_label, needsSections, body) => {
    if (needsSections) await seedSections();
    const request = body();

    const res = await book(request);

    expect(res).toEqual({ status: 400, body: anError });
    expect(await db.appointment.findMany()).toEqual([]);
    expect(await slotBooked(request.slotId)).toBe(false);
  });

  // The route should import @/lib/prisma statically: under vitest, concurrent
  // dynamic imports of a mocked module inside a handler can load the real client.
  it("three patients booking the same slot at the same moment: one gets it, the other two get 409", async () => {
    const body = websiteBody(SLOT.shivamTomorrow);

    const results = await Promise.all(
      [PATIENT, OTHER_PATIENT, THIRD_PATIENT].map((user) => book(body, { user }))
    );

    expect(
      results.map((r) => r.status).sort(),
      "responses: " + JSON.stringify(results)
    ).toEqual([201, 409, 409]);
    for (const r of results.filter((x) => x.status === 409)) {
      expect(r.body).toEqual(anError);
    }
    const winner = results.find((r) => r.status === 201)!;
    const stored = await db.appointment.findMany();
    expect(stored.map((a) => [a.id, a.slotId, a.patientUserId])).toEqual([
      [winner.body.id, SLOT.shivamTomorrow.id, winner.body.patientUserId],
    ]);
    expect([PATIENT.id, OTHER_PATIENT.id, THIRD_PATIENT.id]).toContain(
      winner.body.patientUserId
    );
    expect(await slotBooked(SLOT.shivamTomorrow.id)).toBe(true);
  });

  it("a slot that is already booked: 409, and nothing new is stored", async () => {
    await db.scheduleSlot.update({
      where: { id: SLOT.shivamTomorrow.id },
      data: { booked: true },
    });

    const res = await book(websiteBody(SLOT.shivamTomorrow));

    expect(res).toEqual({ status: 409, body: anError });
    expect(await db.appointment.findMany()).toEqual([]);
  });

  it("a slot that does not exist: 404", async () => {
    const res = await book({ ...websiteBody(SLOT.shivamTomorrow), slotId: "slot_missing" });

    expect(res).toEqual({ status: 404, body: anError });
    expect(await db.appointment.findMany()).toEqual([]);
  });

  it("doctorId or slotId missing: 400", async () => {
    const res = await book({ slotId: SLOT.shivamTomorrow.id });

    expect(res).toEqual({ status: 400, body: anError });
    expect(await db.appointment.findMany()).toEqual([]);
  });

  it.each<[string, () => TestRequestOptions]>([
    ["no session and no token", () => ({})],
    ["a DOCTOR mobile token", () => ({ user: DOCTOR_USER })],
    ["an ADMIN mobile token", () => ({ user: ADMIN })],
    ["an ADMIN web session", () => (webSession(ADMIN), {})],
  ])("not a signed-in patient (%s): 401, nothing stored", async (_label, auth) => {
    const res = await book(
      { ...websiteBody(SLOT.shivamTomorrow), mode: "video", consent: true },
      auth()
    );

    expect(res).toEqual({ status: 401, body: anError });
    expect(await db.appointment.findMany()).toEqual([]);
    expect(await slotBooked(SLOT.shivamTomorrow.id)).toBe(false);
  });
});
