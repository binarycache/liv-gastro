"use client";

import { useState } from "react";
import type { ScheduleSlot } from "@/lib/types";
import { formatDate } from "@/lib/format";

export default function BookingForm({
  doctorId,
  slots,
}: {
  doctorId: string;
  slots: ScheduleSlot[];
}) {
  const [slotId, setSlotId] = useState<string>("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(false);

  const available = slots.filter((s) => !s.booked);

  // Group slots by date
  const byDate = available.reduce<Record<string, ScheduleSlot[]>>((acc, s) => {
    (acc[s.date] ??= []).push(s);
    return acc;
  }, {});
  const dates = Object.keys(byDate).sort();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!slotId) {
      setError("Please select an available time slot.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/appointments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          doctorId,
          slotId,
          patientName: name,
          patientEmail: email,
          patientPhone: phone,
          reason,
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? "Booking failed. Please try again.");
      }
      setSuccess(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Booking failed.");
    } finally {
      setLoading(false);
    }
  }

  if (success) {
    return (
      <div className="card p-8 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-teal-100">
          <svg
            className="h-7 w-7 text-teal-600"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2.5}
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
          </svg>
        </div>
        <h3 className="mt-4 text-xl font-bold text-slate-900">
          Appointment Requested!
        </h3>
        <p className="mt-2 text-slate-500">
          We have received your booking. You will receive a confirmation email
          shortly at <span className="font-medium text-slate-700">{email}</span>.
        </p>
        <button
          onClick={() => {
            setSuccess(false);
            setSlotId("");
            setName("");
            setEmail("");
            setPhone("");
            setReason("");
          }}
          className="btn-secondary mt-6"
        >
          Book Another Slot
        </button>
      </div>
    );
  }

  if (available.length === 0) {
    return (
      <div className="card p-8 text-center">
        <p className="text-slate-500">
          This doctor has no available slots right now. Please check back later.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="card space-y-5 p-6">
      <div>
        <h3 className="text-lg font-bold text-slate-900">Select a time slot</h3>
        <p className="text-sm text-slate-500">
          Choose from the available upcoming appointments.
        </p>
      </div>

      <div className="space-y-4">
        {dates.map((date) => (
          <div key={date}>
            <p className="mb-2 text-sm font-semibold text-slate-700">
              {formatDate(date)}
            </p>
            <div className="flex flex-wrap gap-2">
              {byDate[date].map((s) => (
                <button
                  type="button"
                  key={s.id}
                  onClick={() => setSlotId(s.id)}
                  className={`rounded-lg border px-3.5 py-2 text-sm font-medium transition ${
                    slotId === s.id
                      ? "border-brand-600 bg-brand-600 text-white"
                      : "border-slate-300 bg-white text-slate-700 hover:border-brand-400 hover:bg-brand-50"
                  }`}
                >
                  {s.time}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="name">
            Full Name
          </label>
          <input
            id="name"
            className="input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            placeholder="Jane Doe"
          />
        </div>
        <div>
          <label className="label" htmlFor="phone">
            Phone
          </label>
          <input
            id="phone"
            className="input"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            required
            placeholder="+1 555 0100"
          />
        </div>
      </div>
      <div>
        <label className="label" htmlFor="email">
          Email
        </label>
        <input
          id="email"
          type="email"
          className="input"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          placeholder="jane@example.com"
        />
      </div>
      <div>
        <label className="label" htmlFor="reason">
          Reason for visit (optional)
        </label>
        <textarea
          id="reason"
          className="input min-h-[80px]"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Briefly describe your symptoms or reason for the visit."
        />
      </div>

      {error && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}

      <button type="submit" className="btn-primary w-full" disabled={loading}>
        {loading ? "Booking..." : "Confirm Appointment"}
      </button>
    </form>
  );
}
