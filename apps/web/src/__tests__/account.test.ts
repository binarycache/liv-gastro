import { beforeEach, describe, expect, it, vi } from "vitest";
import { inspect } from "node:util";
import bcrypt from "bcryptjs";
import { POST as mobileLoginPOST } from "@/app/api/auth/mobile/route";
import type { MobileUser } from "@/lib/mobile-auth";
import { db, prisma, resetFakeDb, type Row } from "./fake-db";
import {
  makeMobileToken,
  makeRequest,
  mockServerSession,
  type TestRequestOptions,
} from "./helpers";

// Row s1.c4: doctors get their own logins (prisma/doctor-accounts.ts), any
// signed-in user can change their password (POST /api/auth/password), and the
// app asks who is signed in (GET /api/me). The routes run against the
// in-memory fake of the Prisma client; the store and the route logic are the
// real ones, and bcryptjs is the real library with real hashes.
vi.mock("@/lib/prisma", () => import("./fake-db"));

// prisma/doctor-accounts.ts is a tsx script that makes its own PrismaClient.
// In this file that client is the in-memory fake, so the script never reaches
// a database. The test imports the script the way "tsx prisma/doctor-accounts.ts"
// runs it: importing it runs it (main() at module level, as in
// prisma/sections.ts).
vi.mock("@prisma/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@prisma/client")>();
  class PrismaClient {
    constructor() {
      const fake = (globalThis as { __fakePrismaForScripts?: object })
        .__fakePrismaForScripts;
      if (!fake) throw new Error("account.test: the fake Prisma client is not installed");
      return fake as PrismaClient;
    }
  }
  return { ...actual, PrismaClient };
});
(globalThis as { __fakePrismaForScripts?: object }).__fakePrismaForScripts = prisma;

type Handler = (req: Request) => Promise<Response>;
const mobileLogin = mobileLoginPOST as unknown as Handler;

// Both routes are added by this row. The specifiers are variables so that a
// missing route fails only the tests that call it.
const PASSWORD_ROUTE = "@/app/api/auth/password/route";
const ME_ROUTE = "@/app/api/me/route";

async function passwordHandler(): Promise<Handler> {
  const mod = await import(/* @vite-ignore */ PASSWORD_ROUTE);
  return mod.POST as Handler;
}

async function meHandler(): Promise<Handler> {
  const mod = await import(/* @vite-ignore */ ME_ROUTE);
  return mod.GET as Handler;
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

const anError = { error: expect.stringMatching(/\S/) };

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
const DOCTOR_PASSWORD = "doctor-old-pass-1";
const OTHER_PASSWORD = "other-patient-pass-1";

const PATIENT: MobileUser = {
  id: "user_test_1",
  email: "patient@example.com",
  name: "Test Patient",
  role: "PATIENT",
  doctorId: null,
};
const OTHER_PATIENT: MobileUser = {
  id: "user_test_2",
  email: "other@example.com",
  name: "Other Patient",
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

async function seedUser(user: MobileUser, password: string | null) {
  await db.user.create({
    data: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      doctorId: user.doctorId ?? null,
      phone: "9000000001",
      // Cost 4 keeps the seed fast; bcrypt.compare reads the cost from the hash.
      passwordHash: password === null ? null : bcrypt.hashSync(password, 4),
    },
  });
}

async function userRow(id: string): Promise<Row | null> {
  return db.user.findUnique({ where: { id } });
}

function login(email: string, password: string) {
  return call(
    mobileLogin,
    makeRequest("/api/auth/mobile", { method: "POST", body: { email, password } })
  );
}

beforeEach(async () => {
  resetFakeDb();
  await db.doctor.create({ data: SHIVAM });
  await db.doctor.create({ data: AKANKSHA });
});

describe("POST /api/auth/password: any signed-in user changes their own password", () => {
  beforeEach(async () => {
    await seedUser(PATIENT, PATIENT_PASSWORD);
    await seedUser(OTHER_PATIENT, OTHER_PASSWORD);
    await seedUser(DR_SHIVAM, DOCTOR_PASSWORD);
  });

  async function changePassword(body: unknown, auth: TestRequestOptions) {
    const handler = await passwordHandler();
    return call(
      handler,
      makeRequest("/api/auth/password", { method: "POST", body, ...auth })
    );
  }

  it("a patient's mobile token with the right current password: 200; the new password signs in and the old one no longer does", async () => {
    const res = await changePassword(
      { currentPassword: PATIENT_PASSWORD, newPassword: "patient-new-pass-2" },
      { user: PATIENT }
    );

    expect(res.status).toBe(200);
    const stored = (await userRow(PATIENT.id))!.passwordHash as string;
    expect(await bcrypt.compare("patient-new-pass-2", stored)).toBe(true);
    expect(await bcrypt.compare(PATIENT_PASSWORD, stored)).toBe(false);
    expect(res.text).not.toContain(stored);
    expect(res.text).not.toContain("patient-new-pass-2");

    const withNew = await login(PATIENT.email, "patient-new-pass-2");
    expect(withNew).toMatchObject({ status: 200, body: { user: { id: PATIENT.id } } });
    const withOld = await login(PATIENT.email, PATIENT_PASSWORD);
    expect(withOld.status).toBe(401);
  });

  it("a doctor's web session: 200, only the password hash changes (role and doctor link stay)", async () => {
    webSession(DR_SHIVAM);
    const before = await userRow(DR_SHIVAM.id);

    const res = await changePassword(
      { currentPassword: DOCTOR_PASSWORD, newPassword: "doctor-new-pass-2" },
      {}
    );

    expect(res.status).toBe(200);
    const after = (await userRow(DR_SHIVAM.id))!;
    // The token version rises with the password, to end the older mobile tokens.
    expect({ ...after, passwordHash: "x", tokenVersion: 0 }).toEqual({ ...before, passwordHash: "x", tokenVersion: 0 });
    expect(after).toMatchObject({ role: "DOCTOR", doctorId: SHIVAM.id });
    expect(await bcrypt.compare("doctor-new-pass-2", after.passwordHash)).toBe(true);
  });

  it("a new password of exactly 8 characters is accepted", async () => {
    const res = await changePassword(
      { currentPassword: PATIENT_PASSWORD, newPassword: "eight888" },
      { user: PATIENT }
    );

    expect(res.status).toBe(200);
    expect(await bcrypt.compare("eight888", (await userRow(PATIENT.id))!.passwordHash)).toBe(true);
  });

  it("the wrong current password: 400, the password does not change", async () => {
    const before = await userRow(PATIENT.id);

    const res = await changePassword(
      { currentPassword: "not-my-password", newPassword: "patient-new-pass-2" },
      { user: PATIENT }
    );

    expect(res).toMatchObject({ status: 400, body: anError });
    expect(await userRow(PATIENT.id)).toEqual(before);
  });

  it("a new password of 7 characters: 400, the password does not change", async () => {
    const before = await userRow(PATIENT.id);

    const res = await changePassword(
      { currentPassword: PATIENT_PASSWORD, newPassword: "seven77" },
      { user: PATIENT }
    );

    expect(res).toMatchObject({ status: 400, body: anError });
    expect(await userRow(PATIENT.id)).toEqual(before);
  });

  it.each<[string, () => unknown]>([
    ["no currentPassword", () => ({ newPassword: "patient-new-pass-2" })],
    ["no newPassword", () => ({ currentPassword: PATIENT_PASSWORD })],
    ["a currentPassword that is a number", () => ({ currentPassword: 12345678, newPassword: "patient-new-pass-2" })],
    ["a newPassword that is a number", () => ({ currentPassword: PATIENT_PASSWORD, newPassword: 123456789 })],
    ["a newPassword that is a list", () => ({ currentPassword: PATIENT_PASSWORD, newPassword: ["patient-new-pass-2"] })],
    ["a currentPassword that is an object", () => ({ currentPassword: { toString: PATIENT_PASSWORD }, newPassword: "patient-new-pass-2" })],
    ["a body that is null", () => null],
    ["a body that is a list", () => [PATIENT_PASSWORD, "patient-new-pass-2"]],
  ])("%s: 400, the password does not change", async (_label, body) => {
    const before = await userRow(PATIENT.id);

    const res = await changePassword(body(), { user: PATIENT });

    expect(res).toMatchObject({ status: 400, body: anError });
    expect(await userRow(PATIENT.id)).toEqual(before);
  });

  it("never trusts the body for whose password it is: an id, email or role in the body changes nothing but the caller's own hash", async () => {
    const otherBefore = await userRow(OTHER_PATIENT.id);
    const mineBefore = await userRow(PATIENT.id);

    const res = await changePassword(
      {
        currentPassword: PATIENT_PASSWORD,
        newPassword: "patient-new-pass-2",
        id: OTHER_PATIENT.id,
        userId: OTHER_PATIENT.id,
        email: OTHER_PATIENT.email,
        role: "ADMIN",
        doctorId: SHIVAM.id,
      },
      { user: PATIENT }
    );

    expect(res.status).toBe(200);
    expect(await userRow(OTHER_PATIENT.id)).toEqual(otherBefore);
    const mine = (await userRow(PATIENT.id))!;
    expect({ ...mine, passwordHash: "x", tokenVersion: 0 }).toEqual({ ...mineBefore, passwordHash: "x", tokenVersion: 0 });
    expect(await bcrypt.compare("patient-new-pass-2", mine.passwordHash)).toBe(true);
  });

  it("not signed in: 401 or 403, nothing changes", async () => {
    const before = await db.user.findMany();

    const res = await changePassword(
      { currentPassword: PATIENT_PASSWORD, newPassword: "patient-new-pass-2" },
      {}
    );

    expect([401, 403], "status " + res.status).toContain(res.status);
    expect(res.body).toEqual(anError);
    expect(await db.user.findMany()).toEqual(before);
  });
});

describe("GET /api/me: who is signed in", () => {
  beforeEach(async () => {
    await seedUser(PATIENT, PATIENT_PASSWORD);
    await seedUser(ADMIN, "admin-pass-1");
    await seedUser(DR_SHIVAM, DOCTOR_PASSWORD);
  });

  async function me(auth: TestRequestOptions) {
    const handler = await meHandler();
    return call(handler, makeRequest("/api/me", auth));
  }

  it("a patient's mobile token: 200 with id, name, email, role and doctorId, and no password hash", async () => {
    const res = await me({ user: PATIENT });

    expect(res).toMatchObject({
      status: 200,
      body: {
        id: PATIENT.id,
        name: "Test Patient",
        email: "patient@example.com",
        role: "PATIENT",
        doctorId: null,
      },
    });
    expect(res.body.doctor ?? null).toBeNull();
    expect(res.body).not.toHaveProperty("passwordHash");
    expect(res.text).not.toContain((await userRow(PATIENT.id))!.passwordHash);
  });

  it("a doctor's mobile token: 200 with the doctor link and the doctor record, and no password hash", async () => {
    const res = await me({ user: DR_SHIVAM });

    expect(res).toMatchObject({
      status: 200,
      body: {
        id: DR_SHIVAM.id,
        name: "Dr. Shivam Bajpai",
        email: "shivam@example.com",
        role: "DOCTOR",
        doctorId: SHIVAM.id,
        doctor: {
          id: SHIVAM.id,
          name: SHIVAM.name,
          slug: SHIVAM.slug,
          specialty: SHIVAM.specialty,
        },
      },
    });
    expect(res.body).not.toHaveProperty("passwordHash");
    expect(res.text).not.toContain((await userRow(DR_SHIVAM.id))!.passwordHash);
  });

  it("the admin's web session: 200 with role ADMIN", async () => {
    webSession(ADMIN);

    const res = await me({});

    expect(res).toMatchObject({
      status: 200,
      body: { id: ADMIN.id, email: "admin@example.com", role: "ADMIN", doctorId: null },
    });
  });

  it.each<[string, () => TestRequestOptions]>([
    ["no session and no token", () => ({})],
    ["a token that is not a token", () => ({ token: "not-a-token" })],
    ["a token signed with another secret", () => ({ token: makeMobileToken(PATIENT).split(".")[0] + ".bm90LXRoZS1zaWduYXR1cmU" })],
    ["an expired token", () => ({ token: makeMobileToken(PATIENT, -1) })],
  ])("%s: 401", async (_label, auth) => {
    const res = await me(auth());

    expect(res).toEqual({ status: 401, body: anError, text: expect.any(String) });
  });
});

describe("POST /api/auth/mobile: the same 401 whether the email or the password is wrong", () => {
  it("an unknown email and a wrong password give the same status and text", async () => {
    await seedUser(PATIENT, PATIENT_PASSWORD);

    const unknownEmail = await login("nobody@example.com", PATIENT_PASSWORD);
    const wrongPassword = await login(PATIENT.email, "not-my-password");
    const right = await login(PATIENT.email, PATIENT_PASSWORD);

    expect(unknownEmail.status).toBe(401);
    expect(wrongPassword).toEqual(unknownEmail);
    expect(right.status).toBe(200);
  });
});

describe("prisma/doctor-accounts.ts (npm run db:doctors): the doctors' own logins", () => {
  // Test-only values for the in-memory fake.
  const ENV = {
    DOCTOR_SHIVAM_EMAIL: "dr.shivam@livgastro.test",
    DOCTOR_SHIVAM_PASSWORD: "Shivam-Test-Pass-41",
    DOCTOR_AKANKSHA_EMAIL: "dr.akanksha@livgastro.test",
    DOCTOR_AKANKSHA_PASSWORD: "Akanksha-Test-Pass-52",
  };
  const ENV_NAMES = Object.keys(ENV) as Array<keyof typeof ENV>;
  let runs = 0;

  function show(a: unknown): string {
    return typeof a === "string" ? a : inspect(a, { depth: 6 });
  }

  /**
   * Import the script against the fake client with exactly these variables
   * set, as "tsx prisma/doctor-accounts.ts" would run it, and wait until it
   * disconnects or exits (at most 15 s: bcrypt is slow on purpose). Everything
   * it prints, on any console method or straight to stdout or stderr, is kept.
   */
  async function runDoctorAccounts(env: Partial<typeof ENV>) {
    runs += 1;
    const saved = ENV_NAMES.map((k) => [k, process.env[k]] as const);
    for (const k of ENV_NAMES) delete process.env[k];
    for (const [k, v] of Object.entries(env)) process.env[k] = v;

    const output: string[] = [];
    const exits: unknown[] = [];
    const spies = [
      ...(["log", "info", "warn", "error", "debug", "trace"] as const).map((m) =>
        vi.spyOn(console, m).mockImplementation((...args: unknown[]) => {
          output.push(args.map(show).join(" "));
        })
      ),
      ...([process.stdout, process.stderr] as const).map((stream) =>
        vi.spyOn(stream, "write").mockImplementation(((chunk: unknown) => {
          output.push(show(typeof chunk === "string" ? chunk : String(chunk)));
          return true;
        }) as never)
      ),
      vi.spyOn(process, "exit").mockImplementation(((code?: unknown) => {
        exits.push(code ?? 0);
      }) as unknown as typeof process.exit),
    ];
    const disconnect = vi.spyOn(prisma, "$disconnect");
    try {
      const spec = "../../prisma/doctor-accounts.ts?run=" + runs;
      await import(/* @vite-ignore */ spec);
      for (let i = 0; i < 1500 && disconnect.mock.calls.length === 0 && exits.length === 0; i++) {
        await new Promise((r) => setTimeout(r, 10));
      }
      await new Promise((r) => setTimeout(r, 20));
    } finally {
      disconnect.mockRestore();
      for (const s of spies) s.mockRestore();
      for (const [k, v] of saved) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
    }
    return {
      output,
      failedExits: exits.filter((c) => c !== 0 && c !== "0"),
    };
  }

  /** The DOCTOR logins as "email doctorId", sorted. */
  async function doctorLogins(): Promise<string[]> {
    const users = await db.user.findMany({ where: { role: "DOCTOR" } });
    return users.map((u) => u.email + " " + u.doctorId).sort();
  }

  function expectNoSecrets(output: string[], hashes: string[]) {
    const all = output.join("\n");
    for (const secret of [ENV.DOCTOR_SHIVAM_PASSWORD, ENV.DOCTOR_AKANKSHA_PASSWORD, ...hashes]) {
      expect(all.includes(secret), "the script printed a password or its hash").toBe(false);
    }
  }

  it("with all four variables: one DOCTOR login per doctor, linked by doctorId, holding a bcrypt hash of the given password", { timeout: 30_000 }, async () => {
    const result = await runDoctorAccounts(ENV);

    expect(result.failedExits).toEqual([]);
    expect(await doctorLogins()).toEqual([
      "dr.akanksha@livgastro.test doc_akanksha",
      "dr.shivam@livgastro.test doc_shivam",
    ]);
    const shivam = (await db.user.findUnique({ where: { doctorId: SHIVAM.id } }))!;
    const akanksha = (await db.user.findUnique({ where: { doctorId: AKANKSHA.id } }))!;
    expect(shivam.passwordHash).toMatch(/^\$2[aby]\$\d\d\$/);
    expect(akanksha.passwordHash).toMatch(/^\$2[aby]\$\d\d\$/);
    expect(await bcrypt.compare(ENV.DOCTOR_SHIVAM_PASSWORD, shivam.passwordHash)).toBe(true);
    expect(await bcrypt.compare(ENV.DOCTOR_AKANKSHA_PASSWORD, akanksha.passwordHash)).toBe(true);
    expect(await bcrypt.compare(ENV.DOCTOR_AKANKSHA_PASSWORD, shivam.passwordHash)).toBe(false);
    expectNoSecrets(result.output, [shivam.passwordHash, akanksha.passwordHash]);
  });

  it("after the script, Dr. Shivam signs in to the app with that email and password and is a doctor", { timeout: 30_000 }, async () => {
    await runDoctorAccounts(ENV);

    const res = await login(ENV.DOCTOR_SHIVAM_EMAIL, ENV.DOCTOR_SHIVAM_PASSWORD);

    expect(res).toMatchObject({
      status: 200,
      body: {
        token: expect.stringMatching(/\S/),
        user: { email: ENV.DOCTOR_SHIVAM_EMAIL, role: "DOCTOR", doctorId: SHIVAM.id },
      },
    });
  });

  it("a missing variable skips that doctor with a message naming them, and the other doctor is still set up", { timeout: 30_000 }, async () => {
    const result = await runDoctorAccounts({
      DOCTOR_SHIVAM_EMAIL: ENV.DOCTOR_SHIVAM_EMAIL,
      DOCTOR_SHIVAM_PASSWORD: ENV.DOCTOR_SHIVAM_PASSWORD,
      DOCTOR_AKANKSHA_EMAIL: ENV.DOCTOR_AKANKSHA_EMAIL,
    });

    expect(await doctorLogins()).toEqual(["dr.shivam@livgastro.test doc_shivam"]);
    expect(await db.user.findUnique({ where: { email: ENV.DOCTOR_AKANKSHA_EMAIL } })).toBeNull();
    expect(result.output.some((line) => /akanksha/i.test(line)), JSON.stringify(result.output)).toBe(true);
    const shivam = (await db.user.findUnique({ where: { doctorId: SHIVAM.id } }))!;
    expectNoSecrets(result.output, [shivam.passwordHash]);
  });

  it("never changes a patient: a patient who already uses Dr. Shivam's email stays a patient with their own password", { timeout: 30_000 }, async () => {
    const patient: MobileUser = {
      id: "user_patient_same_email",
      email: ENV.DOCTOR_SHIVAM_EMAIL,
      name: "A Patient",
      role: "PATIENT",
      doctorId: null,
    };
    await seedUser(patient, "patient-own-pass-1");
    const before = await userRow(patient.id);

    const result = await runDoctorAccounts(ENV);

    expect(await userRow(patient.id)).toEqual(before);
    expect(await bcrypt.compare("patient-own-pass-1", (await userRow(patient.id))!.passwordHash)).toBe(true);
    expect((await db.user.findMany({ where: { email: ENV.DOCTOR_SHIVAM_EMAIL } })).map((u) => u.id)).toEqual([
      patient.id,
    ]);
    const hashes = (await db.user.findMany({ where: { role: "DOCTOR" } })).map((u) => u.passwordHash as string);
    expectNoSecrets(result.output, hashes);
  });

  it("never deletes: patients, the admin, slots and appointments survive, and a second run adds no second login", { timeout: 30_000 }, async () => {
    await seedUser(PATIENT, PATIENT_PASSWORD);
    await seedUser(ADMIN, "admin-pass-1");
    await db.scheduleSlot.create({
      data: { id: "slot_1", doctorId: SHIVAM.id, date: "2031-03-11", time: "18:00", booked: true },
    });
    await db.appointment.create({
      data: {
        id: "appt_1",
        doctorId: SHIVAM.id,
        slotId: "slot_1",
        patientUserId: PATIENT.id,
        patientName: PATIENT.name,
        patientEmail: PATIENT.email,
        patientPhone: "9000000001",
      },
    });
    const usersBefore = await db.user.findMany();
    const slotsBefore = await db.scheduleSlot.findMany();
    const apptsBefore = await db.appointment.findMany();
    const doctorsBefore = await db.doctor.findMany();

    const first = await runDoctorAccounts(ENV);
    const loginsAfterFirst = (await db.user.findMany({ where: { role: "DOCTOR" } })).map((u) => u.id).sort();
    const second = await runDoctorAccounts(ENV);

    expect(first.failedExits).toEqual([]);
    expect(second.failedExits).toEqual([]);
    const usersAfter = await db.user.findMany();
    for (const u of usersBefore) {
      expect(usersAfter.find((x) => x.id === u.id), "user " + u.id).toEqual(u);
    }
    expect(await db.scheduleSlot.findMany()).toEqual(slotsBefore);
    expect(await db.appointment.findMany()).toEqual(apptsBefore);
    expect((await db.doctor.findMany()).map((d) => d.id).sort()).toEqual(doctorsBefore.map((d) => d.id).sort());
    expect(loginsAfterFirst).toHaveLength(2);
    expect((await db.user.findMany({ where: { role: "DOCTOR" } })).map((u) => u.id).sort()).toEqual(loginsAfterFirst);
    expect(await doctorLogins()).toEqual([
      "dr.akanksha@livgastro.test doc_akanksha",
      "dr.shivam@livgastro.test doc_shivam",
    ]);
    const shivam = (await db.user.findUnique({ where: { doctorId: SHIVAM.id } }))!;
    expect(await bcrypt.compare(ENV.DOCTOR_SHIVAM_PASSWORD, shivam.passwordHash)).toBe(true);
    expectNoSecrets([...first.output, ...second.output], [shivam.passwordHash]);
  });
});
