import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET as doctorsGET } from "@/app/api/doctors/route";
import { db, prisma, resetFakeDb, type FakeModel, type Row } from "./fake-db";
import { makeRequest } from "./helpers";

// Row s1.c3: the clinic's three sections (Department) tied to their doctors.
// The routes run against the in-memory fake of the Prisma client; the store
// and the route logic are the real ones.
vi.mock("@/lib/prisma", () => import("./fake-db"));

// prisma/sections.ts is a tsx script that makes its own PrismaClient. In this
// file that client is the in-memory fake, so the script never reaches a
// database. The test imports the script the way "tsx prisma/sections.ts" runs
// it: importing it runs it (main() at module level, as in prisma/seed.ts).
// fake-db supports plain per-model calls (upsert, create, update, findUnique);
// nested relation writes such as "doctors: { create: ... }" are not supported.
vi.mock("@prisma/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@prisma/client")>();
  class PrismaClient {
    constructor() {
      const fake = (globalThis as { __fakePrismaForScripts?: object })
        .__fakePrismaForScripts;
      if (!fake) throw new Error("departments.test: the fake Prisma client is not installed");
      return fake as PrismaClient;
    }
  }
  return { ...actual, PrismaClient };
});
(globalThis as { __fakePrismaForScripts?: object }).__fakePrismaForScripts = prisma;

type Handler = (req: Request) => Promise<Response>;

// GET /api/doctors takes no argument before this row; it needs the request
// once it reads ?department=.
const listDoctors = doctorsGET as unknown as Handler;

/** GET /api/departments, a route this row adds. */
async function departmentsHandler(): Promise<Handler> {
  const mod = await import("@/app/api/departments/route");
  return mod.GET as unknown as Handler;
}

/**
 * Call a handler the way Next.js serves it: a thrown error becomes a 500.
 * The thrown message is kept in the body so a failure shows it.
 */
async function call(
  handler: Handler,
  req: Request
): Promise<{ status: number; body: any; text: string }> {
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

/** Rows as a route returns them in JSON (dates as ISO strings). */
function asJson(rows: Row[]): Row[] {
  return JSON.parse(JSON.stringify(rows));
}

function byId(rows: Row[]): Row[] {
  return [...rows].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

const SHIVAM = {
  id: "doc_shivam",
  slug: "dr-shivam-bajpai",
  name: "Dr. Shivam Bajpai",
  specialty: "Hepatologist & Interventional Gastroenterologist",
  bio: "Consultant Hepatologist and Interventional Gastroenterologist at Regency Hospital Lucknow.",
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
  bio: "Consulting Physician and Diabetologist at Regency Hospital Lucknow.",
  experienceYears: 9,
  qualifications: "MBBS, DNB, Fellowship in Diabetes (U.K.)",
  fee: 500,
  imageColor: "#39CABB",
};
const VISITING = {
  id: "doc_visiting",
  slug: "dr-visiting-consultant",
  name: "Dr. Visiting Consultant",
  specialty: "General Physician",
  bio: "Visits on Saturdays.",
  experienceYears: 3,
  qualifications: "MBBS",
  fee: 400,
  imageColor: "#3978BE",
};

/** The doctor fields a patient sees on a section screen. */
function publicFields(d: typeof SHIVAM) {
  return {
    id: d.id,
    slug: d.slug,
    name: d.name,
    specialty: d.specialty,
    qualifications: d.qualifications,
    experienceYears: d.experienceYears,
    fee: d.fee,
    imageColor: d.imageColor,
  };
}

// Test data for the sections (the script's own wording is checked below).
const DIABETES = {
  id: "diabetes",
  name: "Diabetes Care",
  shortName: "Diabetes",
  tagline: "Diabetes and thyroid care with Dr. Akanksha Gupta Bajpai",
  conditions: ["Diabetes", "Thyroid Disorder"],
  sortOrder: 0,
};
const GASTRO_LIVER = {
  id: "gastro-liver",
  name: "Gastroenterology & Hepatology",
  shortName: "Gastro & Liver",
  tagline: "Liver and digestive care with Dr. Shivam Bajpai",
  conditions: ["Fatty liver", "Pancreatitis", "Jaundice"],
  sortOrder: 1,
};
const GENERAL = {
  id: "general-physician",
  name: "General Medicine",
  shortName: "General Physician",
  tagline: "Everyday illness and check-ups",
  conditions: ["Fever/Cough/Cold", "Anemia"],
  sortOrder: 2,
};

async function seedDoctors() {
  for (const d of [SHIVAM, AKANKSHA, VISITING]) await db.doctor.create({ data: d });
}

/**
 * The three sections and their doctors, inserted in an order that is neither
 * sortOrder nor id order.
 */
async function seedSections(sortOrder: Record<string, number> = {}) {
  for (const d of [GENERAL, DIABETES, GASTRO_LIVER]) {
    await model("department").create({
      data: { ...d, sortOrder: sortOrder[d.id] ?? d.sortOrder },
    });
  }
  for (const [doctorId, departmentId] of [
    [SHIVAM.id, GASTRO_LIVER.id],
    [AKANKSHA.id, GENERAL.id],
    [AKANKSHA.id, DIABETES.id],
  ]) {
    await model("doctorDepartment").create({ data: { doctorId, departmentId } });
  }
}

beforeEach(() => {
  resetFakeDb();
});

describe("GET /api/departments: the three sections the app shows as tabs", () => {
  beforeEach(async () => {
    await seedDoctors();
    await seedSections();
  });

  it("returns the three sections in sortOrder, each with its own doctors, without signing in", async () => {
    const list = await departmentsHandler();

    const res = await call(list, makeRequest("/api/departments"));

    expect(res.status).toBe(200);
    expect(res.body.map((d: Row) => d.id)).toEqual([
      "diabetes",
      "gastro-liver",
      "general-physician",
    ]);
    const [diabetes, gastro, general] = res.body;
    expect(diabetes).toMatchObject({
      name: "Diabetes Care",
      shortName: "Diabetes",
      tagline: DIABETES.tagline,
      conditions: ["Diabetes", "Thyroid Disorder"],
    });
    expect(gastro).toMatchObject({
      name: "Gastroenterology & Hepatology",
      shortName: "Gastro & Liver",
      tagline: GASTRO_LIVER.tagline,
      conditions: ["Fatty liver", "Pancreatitis", "Jaundice"],
    });
    expect(general).toMatchObject({
      name: "General Medicine",
      shortName: "General Physician",
      tagline: GENERAL.tagline,
      conditions: ["Fever/Cough/Cold", "Anemia"],
    });
    expect(diabetes.doctors).toHaveLength(1);
    expect(diabetes.doctors[0]).toMatchObject(publicFields(AKANKSHA));
    expect(gastro.doctors).toHaveLength(1);
    expect(gastro.doctors[0]).toMatchObject(publicFields(SHIVAM));
    expect(general.doctors).toHaveLength(1);
    expect(general.doctors[0]).toMatchObject(publicFields(AKANKSHA));
  });

  it("orders by sortOrder, not by name or id", async () => {
    resetFakeDb();
    await seedDoctors();
    await seedSections({ "gastro-liver": 1, "general-physician": 3, diabetes: 5 });
    const list = await departmentsHandler();

    const res = await call(list, makeRequest("/api/departments"));

    expect(res.status).toBe(200);
    expect(res.body.map((d: Row) => d.id)).toEqual([
      "gastro-liver",
      "general-physician",
      "diabetes",
    ]);
  });

  it("shows public doctor fields only: not the doctor's login email or password hash", async () => {
    await db.user.create({
      data: {
        id: "user_doc_shivam",
        email: "shivam.login@example.com",
        name: "Dr. Shivam Bajpai",
        passwordHash: "bcrypt-hash-that-must-not-leak",
        role: "DOCTOR",
        doctorId: SHIVAM.id,
      },
    });
    const list = await departmentsHandler();

    const res = await call(list, makeRequest("/api/departments"));

    expect(res.status).toBe(200);
    const gastro = res.body.find((d: Row) => d.id === "gastro-liver");
    expect(gastro.doctors[0]).toMatchObject(publicFields(SHIVAM));
    expect(gastro.doctors[0]).not.toHaveProperty("user");
    expect(res.text).toContain("Dr. Shivam Bajpai");
    expect(res.text).not.toContain("bcrypt-hash-that-must-not-leak");
    expect(res.text).not.toContain("shivam.login@example.com");
  });

  it("a section with no doctor linked is still listed, with an empty doctor list", async () => {
    await model("doctorDepartment").deleteMany({ where: { departmentId: "general-physician" } });
    const list = await departmentsHandler();

    const res = await call(list, makeRequest("/api/departments"));

    expect(res.status).toBe(200);
    expect(res.body.map((d: Row) => [d.id, d.doctors.map((x: Row) => x.id)])).toEqual([
      ["diabetes", ["doc_akanksha"]],
      ["gastro-liver", ["doc_shivam"]],
      ["general-physician", []],
    ]);
  });
});

describe("GET /api/doctors?department=<id>: one section's doctors", () => {
  beforeEach(async () => {
    await seedDoctors();
  });

  it("without the parameter the list is unchanged: every doctor", async () => {
    const res = await call(listDoctors, makeRequest("/api/doctors"));

    expect(res.status).toBe(200);
    expect(byId(res.body)).toEqual(byId(asJson(await db.doctor.findMany())));
    expect(res.body).toHaveLength(3);
  });

  it.each([
    ["gastro-liver", [SHIVAM.id]],
    ["diabetes", [AKANKSHA.id]],
    ["general-physician", [AKANKSHA.id]],
  ])("department=%s gives only that section's doctors, in the same shape as the full list", async (departmentId, ids) => {
    await seedSections();

    const res = await call(
      listDoctors,
      makeRequest("/api/doctors?department=" + departmentId)
    );

    const expected = await db.doctor.findMany({ where: { id: { in: ids } } });
    expect(res.status).toBe(200);
    expect(byId(res.body)).toEqual(byId(asJson(expected)));
  });

  it("an unknown section gives an empty list", async () => {
    await seedSections();

    const res = await call(listDoctors, makeRequest("/api/doctors?department=cardiology"));

    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });
});

describe("prisma/sections.ts (npm run db:sections): the sections in the data", () => {
  let runs = 0;

  /**
   * Import the script against the fake client, as "tsx prisma/sections.ts"
   * would run it, and wait until it disconnects (or 500 ms pass).
   */
  async function runSectionsScript() {
    runs += 1;
    const exits: unknown[] = [];
    const errors: unknown[] = [];
    const disconnect = vi.spyOn(prisma, "$disconnect");
    const exit = vi
      .spyOn(process, "exit")
      .mockImplementation(((code?: unknown) => {
        exits.push(code ?? 0);
      }) as unknown as typeof process.exit);
    const consoleError = vi.spyOn(console, "error").mockImplementation((...args) => {
      errors.push(args.map((a) => (a instanceof Error ? a.message : a)));
    });
    try {
      const spec = "../../prisma/sections.ts?run=" + runs;
      await import(/* @vite-ignore */ spec);
      for (let i = 0; i < 50 && disconnect.mock.calls.length === 0 && exits.length === 0; i++) {
        await new Promise((r) => setTimeout(r, 10));
      }
      await new Promise((r) => setTimeout(r, 10));
    } finally {
      disconnect.mockRestore();
      exit.mockRestore();
      consoleError.mockRestore();
    }
    return { failedExits: exits.filter((c) => c !== 0 && c !== "0"), errors };
  }

  /** Every table of the fake, for before and after comparisons. */
  async function snapshot(): Promise<Record<string, Row[]>> {
    const out: Record<string, Row[]> = {};
    for (const key of Object.keys(db).filter((k) => !k.startsWith("$"))) {
      out[key] = await db[key].findMany();
    }
    return out;
  }

  function rowKey(row: Row): string {
    return row.id ?? row.doctorId + "|" + row.departmentId;
  }

  beforeEach(async () => {
    await db.doctor.create({ data: SHIVAM });
    await db.doctor.create({ data: AKANKSHA });
  });

  it("creates the three sections of the table, in tab order, each tied to its doctor by slug", async () => {
    const result = await runSectionsScript();

    expect(result).toEqual({ failedExits: [], errors: [] });
    const departments = await model("department").findMany({ orderBy: { sortOrder: "asc" } });
    expect(departments.map((d) => [d.id, d.name, d.shortName])).toEqual([
      ["diabetes", "Diabetes Care", "Diabetes"],
      ["gastro-liver", "Gastroenterology & Hepatology", "Gastro & Liver"],
      ["general-physician", "General Medicine", "General Physician"],
    ]);
    // Distinct sortOrder values, so the tab order is fixed.
    expect(new Set(departments.map((d) => d.sortOrder)).size).toBe(3);
    const links = await model("doctorDepartment").findMany();
    expect(links.map((l) => l.departmentId + " " + l.doctorId).sort()).toEqual([
      "diabetes doc_akanksha",
      "gastro-liver doc_shivam",
      "general-physician doc_akanksha",
    ]);
    for (const d of departments) {
      // One line, not empty.
      expect(d.tagline).toMatch(/^[^\r\n]*\S[^\r\n]*$/);
      expect(d.conditions.length).toBeGreaterThan(0);
      for (const c of d.conditions) expect(c).toMatch(/\S/);
    }
  });

  it("sets Dr. Akanksha's medical council registration number, DMC-72949", async () => {
    const result = await runSectionsScript();

    expect(result).toEqual({ failedExits: [], errors: [] });
    const akanksha = await db.doctor.findUnique({ where: { id: AKANKSHA.id } });
    expect(akanksha?.registrationNumber).toBe("DMC-72949");
  });

  it("updates an existing section, deletes nothing, and a second run changes nothing", async () => {
    // A stale Diabetes row, a section and links the clinic added by hand,
    // and a booked appointment: all must survive.
    await model("department").create({
      data: {
        id: "diabetes",
        name: "Old Diabetes",
        shortName: "Sugar",
        tagline: "old tagline",
        conditions: ["Old"],
        sortOrder: 9,
      },
    });
    await model("department").create({
      data: {
        id: "nutrition",
        name: "Nutrition",
        shortName: "Diet",
        tagline: "Diet advice",
        conditions: ["Obesity"],
        sortOrder: 50,
      },
    });
    await model("doctorDepartment").create({
      data: { doctorId: SHIVAM.id, departmentId: "nutrition" },
    });
    await model("doctorDepartment").create({
      data: { doctorId: SHIVAM.id, departmentId: "diabetes" },
    });
    await db.doctor.create({ data: VISITING });
    await db.user.create({
      data: { id: "user_patient", email: "p@example.com", name: "P", role: "PATIENT" },
    });
    await db.scheduleSlot.create({
      data: { id: "slot_1", doctorId: SHIVAM.id, date: "2031-03-11", time: "18:00", booked: true },
    });
    await db.appointment.create({
      data: {
        id: "appt_1",
        doctorId: SHIVAM.id,
        slotId: "slot_1",
        patientUserId: "user_patient",
        patientName: "P",
        patientEmail: "p@example.com",
        patientPhone: "9000000001",
      },
    });
    const before = await snapshot();

    const first = await runSectionsScript();
    const afterFirst = await snapshot();
    const second = await runSectionsScript();
    const afterSecond = await snapshot();

    expect(first).toEqual({ failedExits: [], errors: [] });
    expect(second).toEqual({ failedExits: [], errors: [] });
    for (const [table, rows] of Object.entries(before)) {
      const kept = new Set(afterFirst[table].map(rowKey));
      expect(rows.map(rowKey).filter((k) => !kept.has(k))).toEqual([]);
    }
    expect(afterFirst.appointment).toEqual(before.appointment);
    expect(afterFirst.scheduleSlot).toEqual(before.scheduleSlot);
    expect(afterFirst.user).toEqual(before.user);
    const diabetes = afterFirst.department.find((d) => d.id === "diabetes");
    expect(diabetes).toMatchObject({ name: "Diabetes Care", shortName: "Diabetes" });
    const tabOrder = afterFirst.department
      .filter((d) => d.id !== "nutrition")
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((d) => d.id);
    expect(tabOrder).toEqual(["diabetes", "gastro-liver", "general-physician"]);
    expect(afterFirst.doctorDepartment.map(rowKey).sort()).toEqual([
      "doc_akanksha|diabetes",
      "doc_akanksha|general-physician",
      "doc_shivam|diabetes",
      "doc_shivam|gastro-liver",
      "doc_shivam|nutrition",
    ]);
    expect(afterSecond).toEqual(afterFirst);
  });
});

