import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PATCH, POST as postAppointmentRoute } from "@/app/api/appointments/route";
import { POST as postCreateOrder } from "@/app/api/payments/create-order/route";
import { POST as postVerify } from "@/app/api/payments/verify/route";
import { POST as postWebhook } from "@/app/api/payments/webhook/route";
import type { MobileUser } from "@/lib/mobile-auth";
import { db, resetFakeDb, type Row } from "./fake-db";
import { defaultTestUser, makeRequest, mockServerSession } from "./helpers";

// Row s1.c4, security finding SEC1: a payment must never bring a cancelled,
// completed or no-show visit back to confirmed. Today create-order takes an
// order for a cancelled visit, and verify and the webhook set the status to
// confirmed whatever it was, so a visit cancelled before its payment arrives
// comes back while its slot is free and a second patient can book that slot:
// two confirmed visits on one slot.
//
// Required: create-order refuses (409) a visit that is not pending or
// confirmed-and-unpaid; verify and the webhook confirm only a pending visit,
// and otherwise leave its status alone while still recording the payment
// (paymentStatus "paid" and the payment id) so it can be refunded.
//
// The routes run against the in-memory fake of the Prisma client; the store
// and the route logic are the real ones. Only the Razorpay SDK client is
// faked (create-order is the only route that calls it); nothing reaches the
// network. The secrets below are test strings, not keys.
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
type Result = { status: number; body: any };

const KEY_SECRET = "test-razorpay-key-secret";
const WEBHOOK_SECRET = "test-razorpay-webhook-secret";
const PUBLIC_KEY_ID = "rzp_test_public_key_id";

/**
 * Call a handler the way Next.js serves it: a thrown error becomes a 500.
 * The thrown message is kept in the body so a failure shows it.
 */
async function call(handler: unknown, req: Request): Promise<Result> {
  let res: Response;
  try {
    res = await (handler as Handler)(req);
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
/** The fee of 600 rupees in paise, what Razorpay is asked to charge. */
const FEE_PAISE = 60000;

const PATIENT: MobileUser = defaultTestUser;
const OTHER_PATIENT: MobileUser = {
  id: "user_test_2",
  email: "other@example.com",
  name: "Other Patient",
  role: "PATIENT",
  doctorId: null,
};

// Times are Lucknow clinic time; now is 11:30 on 2031-03-10.
/** Tomorrow evening, free: the slot the payment stories book. */
const SLOT = { id: "slot_shivam_0311_1800", doctorId: SHIVAM.id, date: "2031-03-11", time: "18:00" };

/** Statuses that keep a slot taken; only a cancel gives the slot back. */
const HOLDS = ["pending", "confirmed", "completed", "no-show"];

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

/** POST /api/appointments from the app, as this patient. */
function book(slot: { id: string; doctorId: string }, user: MobileUser) {
  return call(
    postAppointmentRoute,
    makeRequest("/api/appointments", {
      method: "POST",
      body: { doctorId: slot.doctorId, slotId: slot.id, patientPhone: "9000000001" },
      user,
    })
  );
}

/** PATCH /api/appointments {id, action: "cancel"} from the app, as this patient. */
function cancel(id: string, user: MobileUser) {
  return call(
    PATCH,
    makeRequest("/api/appointments", {
      method: "PATCH",
      body: { id, action: "cancel" },
      user,
    })
  );
}

/** POST /api/payments/create-order from the website, as this patient. */
function createOrder(appointmentId: string, user: MobileUser) {
  webSession(user);
  return call(
    postCreateOrder,
    makeRequest("/api/payments/create-order", {
      method: "POST",
      body: { appointmentId },
    })
  );
}

/** The signature Razorpay Checkout hands back after a payment. */
function checkoutSignature(orderId: string, paymentId: string): string {
  return createHmac("sha256", KEY_SECRET).update(orderId + "|" + paymentId).digest("hex");
}

/** POST /api/payments/verify from the website with a valid signature, as the paying patient. */
function verifyPayment(appointmentId: string, orderId: string, paymentId: string) {
  webSession(PATIENT);
  return call(
    postVerify,
    makeRequest("/api/payments/verify", {
      method: "POST",
      body: {
        razorpay_order_id: orderId,
        razorpay_payment_id: paymentId,
        razorpay_signature: checkoutSignature(orderId, paymentId),
        appointmentId,
      },
    })
  );
}

/** Razorpay's payment.captured webhook, signed with the webhook secret. */
function capturedWebhook(orderId: string, paymentId: string) {
  const event = {
    entity: "event",
    event: "payment.captured",
    payload: {
      payment: {
        entity: {
          id: paymentId,
          entity: "payment",
          order_id: orderId,
          status: "captured",
          amount: FEE_PAISE,
          currency: "INR",
        },
      },
    },
  };
  // makeRequest sends JSON.stringify(body), so this is the raw body Razorpay signs.
  const signature = createHmac("sha256", WEBHOOK_SECRET)
    .update(JSON.stringify(event))
    .digest("hex");
  return call(
    postWebhook,
    makeRequest("/api/payments/webhook", {
      method: "POST",
      body: event,
      headers: { "x-razorpay-signature": signature },
    })
  );
}

async function appt(id: string): Promise<Row | null> {
  return db.appointment.findUnique({ where: { id } });
}

async function slotBooked(id: string): Promise<boolean | undefined> {
  return (await db.scheduleSlot.findUnique({ where: { id } }))?.booked;
}

/** The ids of the visits that hold this slot, oldest first. */
async function holdersOf(slotId: string): Promise<string[]> {
  const rows = await db.appointment.findMany({
    where: { slotId, status: { in: HOLDS } },
    orderBy: { createdAt: "asc" },
  });
  return rows.map((r) => r.id);
}

/**
 * The bad states this finding produces: two visits holding one slot, a free
 * slot under a live visit (which lets a second patient in), and a booked slot
 * nobody holds.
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
  return out;
}

/** A visit put straight into the database, with its own slot. */
async function seedVisit(
  id: string,
  status: string,
  payment: { paymentStatus: string; razorpayOrderId: string | null },
  slot: { date: string; time: string }
) {
  await db.scheduleSlot.create({
    data: {
      id: "slot_" + id,
      doctorId: SHIVAM.id,
      date: slot.date,
      time: slot.time,
      booked: status !== "cancelled",
    },
  });
  await db.appointment.create({
    data: {
      id,
      doctorId: SHIVAM.id,
      slotId: "slot_" + id,
      patientUserId: PATIENT.id,
      patientName: PATIENT.name,
      patientEmail: PATIENT.email,
      patientPhone: "9000000001",
      reason: "Follow-up",
      status,
      paymentStatus: payment.paymentStatus,
      amountPaise: payment.razorpayOrderId ? FEE_PAISE : 0,
      razorpayOrderId: payment.razorpayOrderId,
    },
  });
  return { id, slotId: "slot_" + id };
}

let orderSeq = 0;

async function seedBase() {
  resetFakeDb();
  await db.doctor.create({ data: SHIVAM });
  for (const user of [PATIENT, OTHER_PATIENT]) {
    await db.user.create({
      data: { id: user.id, email: user.email, name: user.name, role: user.role },
    });
  }
  await db.scheduleSlot.create({ data: { ...SLOT, booked: false } });
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  vi.stubEnv("RAZORPAY_KEY_SECRET", KEY_SECRET);
  vi.stubEnv("RAZORPAY_WEBHOOK_SECRET", WEBHOOK_SECRET);
  vi.stubEnv("NEXT_PUBLIC_RAZORPAY_KEY_ID", PUBLIC_KEY_ID);
  orderSeq = 0;
  razorpay.ordersCreate.mockReset();
  razorpay.ordersCreate.mockImplementation(
    async (args: { amount: number; currency: string; receipt: string }) => {
      orderSeq += 1;
      return {
        id: "order_test_" + orderSeq,
        entity: "order",
        amount: args.amount,
        currency: args.currency,
        receipt: args.receipt,
        status: "created",
      };
    }
  );
  await seedBase();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

/** The patient books SLOT and opens a Razorpay order for it. */
async function bookAndOrder(): Promise<{ id: string; orderId: string }> {
  const booked = await book(SLOT, PATIENT);
  expect(booked.status).toBe(201);
  const id: string = booked.body.id;
  const order = await createOrder(id, PATIENT);
  expect(order.status).toBe(200);
  expect(order.body.orderId).toBe("order_test_1");
  return { id, orderId: order.body.orderId };
}

/** Book, open an order, then cancel before the payment arrives. */
async function bookOrderCancel(): Promise<{ id: string; orderId: string }> {
  const { id, orderId } = await bookAndOrder();
  const cancelled = await cancel(id, PATIENT);
  expect(cancelled.status).toBe(200);
  expect(await appt(id)).toMatchObject({
    status: "cancelled",
    paymentStatus: "created",
    razorpayOrderId: orderId,
  });
  expect(await slotBooked(SLOT.id)).toBe(false);
  return { id, orderId };
}

describe("POST /api/payments/create-order takes an order only for a visit that is still open", () => {
  it("a pending visit: 200, one Razorpay order for the doctor's fee, and the visit records the order", async () => {
    const booked = await book(SLOT, PATIENT);
    expect(booked.status).toBe(201);
    const id: string = booked.body.id;

    const res = await createOrder(id, PATIENT);

    expect(res).toEqual({
      status: 200,
      body: {
        orderId: "order_test_1",
        amount: FEE_PAISE,
        currency: "INR",
        key: PUBLIC_KEY_ID,
        appointmentId: id,
        doctorName: SHIVAM.name,
      },
    });
    expect(razorpay.ordersCreate).toHaveBeenCalledTimes(1);
    expect(razorpay.ordersCreate.mock.calls[0][0]).toMatchObject({
      amount: FEE_PAISE,
      currency: "INR",
      notes: { appointmentId: id, doctorId: SHIVAM.id, patientUserId: PATIENT.id },
    });
    expect(await appt(id)).toMatchObject({
      status: "pending",
      paymentStatus: "created",
      amountPaise: FEE_PAISE,
      razorpayOrderId: "order_test_1",
    });
  });

  it("a confirmed visit that is not paid yet: 200 and an order", async () => {
    const v = await seedVisit(
      "confirmed_unpaid",
      "confirmed",
      { paymentStatus: "unpaid", razorpayOrderId: null },
      { date: "2031-03-11", time: "19:00" }
    );

    const res = await createOrder(v.id, PATIENT);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ orderId: "order_test_1", amount: FEE_PAISE, appointmentId: v.id });
    expect(razorpay.ordersCreate).toHaveBeenCalledTimes(1);
    expect(await appt(v.id)).toMatchObject({
      status: "confirmed",
      paymentStatus: "created",
      razorpayOrderId: "order_test_1",
    });
  });

  it.each([
    ["cancelled", { date: "2031-03-11", time: "19:00" }],
    ["completed", { date: "2031-03-10", time: "10:00" }],
    ["no-show", { date: "2031-03-10", time: "10:30" }],
  ])("a %s visit: 409, no Razorpay order is created, and the visit is unchanged", async (status, slot) => {
    const v = await seedVisit(
      "visit_" + status.replace("-", "_"),
      status,
      { paymentStatus: "unpaid", razorpayOrderId: null },
      slot
    );
    const before = await appt(v.id);

    const res = await createOrder(v.id, PATIENT);

    expect(res).toEqual({ status: 409, body: anError });
    expect(razorpay.ordersCreate).not.toHaveBeenCalled();
    expect(await appt(v.id)).toEqual(before);
  });

  it("book, cancel, then try to pay: 409, no Razorpay order, the visit stays cancelled and unpaid, the slot stays free", async () => {
    const booked = await book(SLOT, PATIENT);
    expect(booked.status).toBe(201);
    const id: string = booked.body.id;
    expect((await cancel(id, PATIENT)).status).toBe(200);
    const before = await appt(id);
    expect(before).toMatchObject({ status: "cancelled", paymentStatus: "unpaid", razorpayOrderId: null });

    const res = await createOrder(id, PATIENT);

    expect(res).toEqual({ status: 409, body: anError });
    expect(razorpay.ordersCreate).not.toHaveBeenCalled();
    expect(await appt(id)).toEqual(before);
    expect(await slotBooked(SLOT.id)).toBe(false);
  });
});

type Payer = {
  name: string;
  pay: (appointmentId: string, orderId: string, paymentId: string) => Promise<Result>;
  /** The response a payment for a pending visit gets. */
  confirmedResponse: (appointmentId: string) => Result;
  /** Checks the response a payment for a visit that is no longer pending gets. */
  expectNotConfirmedResponse: (res: Result) => void;
};

const PAYERS: Payer[] = [
  {
    name: "POST /api/payments/verify",
    pay: (appointmentId, orderId, paymentId) => verifyPayment(appointmentId, orderId, paymentId),
    confirmedResponse: (appointmentId) => ({
      status: 200,
      body: { success: true, appointmentId, status: "confirmed", paymentStatus: "paid" },
    }),
    expectNotConfirmedResponse: (res) => {
      // The signature was good and the payment is recorded: not a 400, 404 or 500.
      expect([200, 409]).toContain(res.status);
      // The website must not be told the visit is confirmed.
      expect(res.body?.status).not.toBe("confirmed");
    },
  },
  {
    name: "POST /api/payments/webhook",
    pay: (_appointmentId, orderId, paymentId) => capturedWebhook(orderId, paymentId),
    confirmedResponse: () => ({ status: 200, body: { ok: true } }),
    expectNotConfirmedResponse: (res) => {
      // Razorpay retries any webhook that does not get a 2xx.
      expect(res).toEqual({ status: 200, body: { ok: true } });
    },
  },
];

describe.each(PAYERS.map((p) => [p.name, p] as const))("%s confirms only a pending visit", (_name, payer) => {
  it("a pending visit: confirmed, paid, the payment id recorded, the slot stays booked", async () => {
    const { id, orderId } = await bookAndOrder();

    const res = await payer.pay(id, orderId, "pay_test_1");

    expect(res).toEqual(payer.confirmedResponse(id));
    expect(await appt(id)).toMatchObject({
      status: "confirmed",
      paymentStatus: "paid",
      razorpayOrderId: orderId,
      razorpayPaymentId: "pay_test_1",
    });
    expect(await slotBooked(SLOT.id)).toBe(true);
    expect(await badStates()).toEqual([]);
  });

  it("SEC1: book, cancel, then the payment arrives: the visit stays cancelled but records the payment, and a second patient's booking is the only one on the slot", async () => {
    const { id, orderId } = await bookOrderCancel();

    const res = await payer.pay(id, orderId, "pay_test_1");

    payer.expectNotConfirmedResponse(res);
    expect(await appt(id)).toMatchObject({
      status: "cancelled",
      paymentStatus: "paid",
      razorpayOrderId: orderId,
      razorpayPaymentId: "pay_test_1",
    });
    expect(await slotBooked(SLOT.id)).toBe(false);

    const second = await book(SLOT, OTHER_PATIENT);

    expect(second.status).toBe(201);
    expect(second.body).toMatchObject({ patientUserId: OTHER_PATIENT.id, slotId: SLOT.id, status: "pending" });
    expect(await holdersOf(SLOT.id)).toEqual([second.body.id]);
    expect(await slotBooked(SLOT.id)).toBe(true);
    expect(await appt(id)).toMatchObject({ status: "cancelled", paymentStatus: "paid" });
    expect(await badStates()).toEqual([]);
  });

  it("SEC1: book, cancel, a second patient books the slot, then the late payment arrives: the second patient's visit stays the only one on the slot", async () => {
    const { id, orderId } = await bookOrderCancel();
    const second = await book(SLOT, OTHER_PATIENT);
    expect(second.status).toBe(201);
    const before = await appt(second.body.id);

    const res = await payer.pay(id, orderId, "pay_test_1");

    payer.expectNotConfirmedResponse(res);
    expect(await appt(id)).toMatchObject({
      status: "cancelled",
      paymentStatus: "paid",
      razorpayOrderId: orderId,
      razorpayPaymentId: "pay_test_1",
    });
    expect(await holdersOf(SLOT.id)).toEqual([second.body.id]);
    expect(await appt(second.body.id)).toEqual(before);
    expect(await slotBooked(SLOT.id)).toBe(true);
    expect(await badStates()).toEqual([]);
  });

  it.each([
    ["completed", { date: "2031-03-10", time: "10:00" }],
    ["no-show", { date: "2031-03-10", time: "10:30" }],
  ])("a %s visit whose payment arrives late: the status stays, the payment is recorded", async (status, slot) => {
    const orderId = "order_seeded_" + status.replace("-", "_");
    const v = await seedVisit(
      "visit_" + status.replace("-", "_"),
      status,
      { paymentStatus: "created", razorpayOrderId: orderId },
      slot
    );

    const res = await payer.pay(v.id, orderId, "pay_test_late");

    payer.expectNotConfirmedResponse(res);
    expect(await appt(v.id)).toMatchObject({
      status,
      paymentStatus: "paid",
      razorpayOrderId: orderId,
      razorpayPaymentId: "pay_test_late",
    });
    expect(await slotBooked(v.slotId)).toBe(true);
    expect(await badStates()).toEqual([]);
  });

  it("a cancel and the payment sent together, in either order and at every interleaving: the visit ends cancelled and paid, its slot free", async () => {
    // The fake takes no locks, so two requests interleave at every await the
    // way concurrent requests do. Starting the second request a few
    // microtask ticks later walks it across every await of the first, so a
    // payment that read "pending" before the cancel and wrote "confirmed"
    // after it is caught. Whichever lands first, the end state is the same:
    // a cancel moves pending or confirmed to cancelled and frees the slot.
    const failures: string[] = [];
    for (const paymentFirst of [false, true]) {
      for (let offset = 0; offset <= 40; offset++) {
        await seedBase();
        orderSeq = 0;
        const booked = await book(SLOT, PATIENT);
        const id: string = booked.body.id;
        const order = await createOrder(id, PATIENT);
        const orderId: string = order.body.orderId;
        const paymentId = "pay_race_" + offset;

        const first = paymentFirst ? payer.pay(id, orderId, paymentId) : cancel(id, PATIENT);
        for (let i = 0; i < offset; i++) await Promise.resolve();
        const second = paymentFirst ? cancel(id, PATIENT) : payer.pay(id, orderId, paymentId);
        const [r1, r2] = await Promise.all([first, second]);
        const cancelled = paymentFirst ? r2 : r1;

        const row = await appt(id);
        const state = {
          booking: booked.status,
          order: order.status,
          cancel: cancelled.status,
          status: row?.status,
          paymentStatus: row?.paymentStatus,
          razorpayPaymentId: row?.razorpayPaymentId,
          slotBooked: await slotBooked(SLOT.id),
          bad: await badStates(),
        };
        const expected = {
          booking: 201,
          order: 200,
          cancel: 200,
          status: "cancelled",
          paymentStatus: "paid",
          razorpayPaymentId: paymentId,
          slotBooked: false,
          bad: [],
        };
        if (JSON.stringify(state) !== JSON.stringify(expected)) {
          failures.push(
            (paymentFirst ? "payment first, cancel " : "cancel first, payment ") +
              offset + " ticks later: " + JSON.stringify(state)
          );
        }
      }
    }
    expect(failures).toEqual([]);
  });
});
