"use client";

import { useEffect, useMemo, useState } from "react";
import { useSession } from "next-auth/react";
import type { Doctor, ScheduleSlot } from "@/lib/types";
import { formatDate } from "@/lib/format";
import { timesForDoctorSlug } from "@/lib/clinic-hours";

export default function AdminSchedulesPage() {
  const { data: session } = useSession();
  const role = session?.user?.role;
  const linkedDoctorId = session?.user?.doctorId ?? "";

  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [slots, setSlots] = useState<ScheduleSlot[]>([]);
  const [selectedDoctor, setSelectedDoctor] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [error, setError] = useState("");
  const [okMsg, setOkMsg] = useState("");
  const [loading, setLoading] = useState(true);

  const selected = doctors.find((d) => d.id === selectedDoctor);
  const presetTimes = useMemo(
    () => timesForDoctorSlug(selected?.slug),
    [selected?.slug]
  );

  async function loadSlots(doctorId: string) {
    setLoading(true);
    const res = await fetch(`/api/schedules?doctorId=${doctorId}`, {
      cache: "no-store",
    });
    setSlots(await res.json());
    setLoading(false);
  }

  useEffect(() => {
    (async () => {
      const res = await fetch("/api/doctors", { cache: "no-store" });
      const data: Doctor[] = await res.json();
      setDoctors(data);
      if (role === "DOCTOR" && linkedDoctorId) {
        setSelectedDoctor(linkedDoctorId);
      } else if (data.length > 0) {
        setSelectedDoctor(data[0].id);
      }
    })();
  }, [role, linkedDoctorId]);

  useEffect(() => {
    if (selectedDoctor) loadSlots(selectedDoctor);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedDoctor]);

  const byDate = slots.reduce<Record<string, ScheduleSlot[]>>((acc, s) => {
    (acc[s.date] ??= []).push(s);
    return acc;
  }, {});
  const dates = Object.keys(byDate).sort();

  async function addSlot(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setOkMsg("");
    if (!selectedDoctor || !date || !time) {
      setError("Doctor, date and time are required.");
      return;
    }
    const res = await fetch("/api/schedules", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ doctorId: selectedDoctor, date, time }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error ?? "Could not add slot.");
      return;
    }
    setTime("");
    setOkMsg("Slot published. Patients can book it now.");
    await loadSlots(selectedDoctor);
  }

  async function generateDay() {
    setError("");
    setOkMsg("");
    if (!selectedDoctor || !date) {
      setError("Select a doctor and date first.");
      return;
    }
    const items = presetTimes.map((t) => ({
      doctorId: selectedDoctor,
      date,
      time: t,
    }));
    const res = await fetch("/api/schedules", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ items }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error ?? "Could not generate slots.");
      return;
    }
    const data = await res.json();
    setOkMsg(`Published ${data.created ?? items.length} open slots for ${date}.`);
    await loadSlots(selectedDoctor);
  }

  async function removeSlot(id: string) {
    setError("");
    setOkMsg("");
    const res = await fetch(`/api/schedules?id=${id}`, { method: "DELETE" });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error ?? "Could not remove slot.");
      return;
    }
    if (selectedDoctor) await loadSlots(selectedDoctor);
  }

  const doctorOptions =
    role === "DOCTOR" && linkedDoctorId
      ? doctors.filter((d) => d.id === linkedDoctorId)
      : doctors;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-brand-600">Availability</h1>
        <p className="text-[var(--lg-body)]">
          Set when you are free. Open slots appear instantly for patient
          booking and Razorpay checkout.
        </p>
      </div>

      <div className="card p-5">
        <label className="label">Doctor</label>
        <select
          className="input"
          value={selectedDoctor}
          onChange={(e) => setSelectedDoctor(e.target.value)}
          disabled={role === "DOCTOR"}
        >
          {doctorOptions.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name} — ₹{d.fee}
            </option>
          ))}
        </select>
        {selected && (
          <p className="mt-2 text-xs text-slate-500">
            Clinic preset for {selected.name}: {presetTimes.join(", ")}
          </p>
        )}
      </div>

      <form onSubmit={addSlot} className="card space-y-4 p-6">
        <h2 className="font-bold text-brand-600">Publish a slot</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label">Date</label>
            <input
              type="date"
              className="input"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="label">Time</label>
            <input
              type="time"
              className="input"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              step={1800}
              required
            />
          </div>
        </div>
        {error && (
          <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        )}
        {okMsg && (
          <p className="rounded-lg bg-teal-50 px-3 py-2 text-sm text-teal-800">
            {okMsg}
          </p>
        )}
        <div className="flex flex-wrap gap-3">
          <button type="submit" className="btn-primary">
            Publish slot
          </button>
          <button type="button" onClick={generateDay} className="btn-secondary">
            Publish clinic day ({presetTimes.length} slots)
          </button>
        </div>
      </form>

      <div className="card overflow-hidden">
        <div className="border-b border-slate-100 px-6 py-4">
          <h2 className="font-bold text-brand-600">
            Published slots ({slots.length})
          </h2>
          <p className="text-xs text-slate-500">
            {slots.filter((s) => !s.booked).length} open ·{" "}
            {slots.filter((s) => s.booked).length} booked
          </p>
        </div>
        {!selectedDoctor ? (
          <p className="p-6 text-sm text-slate-500">Select a doctor.</p>
        ) : loading ? (
          <p className="p-6 text-sm text-slate-500">Loading…</p>
        ) : slots.length === 0 ? (
          <p className="p-6 text-sm text-slate-500">
            No slots yet. Publish above so patients can book.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {dates.map((d) => (
              <div key={d} className="px-6 py-4">
                <p className="mb-2 text-sm font-semibold text-brand-600">
                  {formatDate(d)}
                </p>
                <div className="flex flex-wrap gap-2">
                  {byDate[d]
                    .sort((a, b) => a.time.localeCompare(b.time))
                    .map((s) => (
                      <span
                        key={s.id}
                        className={`inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium ${
                          s.booked
                            ? "bg-slate-100 text-slate-400 line-through"
                            : "border border-teal-200 bg-teal-50 text-teal-900"
                        }`}
                      >
                        {s.time}
                        {s.booked ? (
                          <span className="text-xs">booked</span>
                        ) : (
                          <button
                            onClick={() => removeSlot(s.id)}
                            className="text-teal-700/60 hover:text-red-600"
                            aria-label="delete slot"
                            type="button"
                          >
                            ✕
                          </button>
                        )}
                      </span>
                    ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
