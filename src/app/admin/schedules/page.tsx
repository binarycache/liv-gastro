"use client";

import { useEffect, useState } from "react";
import type { Doctor, ScheduleSlot } from "@/lib/types";
import { formatDate, initials } from "@/lib/format";

const DEFAULT_TIMES = ["09:00", "10:30", "12:00", "14:00", "15:30", "17:00"];

export default function AdminSchedulesPage() {
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [slots, setSlots] = useState<ScheduleSlot[]>([]);
  const [selectedDoctor, setSelectedDoctor] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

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
      if (data.length > 0) setSelectedDoctor(data[0].id);
    })();
  }, []);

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
      setError(data.error ?? "Could not add slot (maybe it already exists).");
      return;
    }
    setTime("");
    await loadSlots(selectedDoctor);
  }

  async function generateDay() {
    setError("");
    if (!selectedDoctor || !date) {
      setError("Select a doctor and date first.");
      return;
    }
    const items = DEFAULT_TIMES.map((t) => ({
      doctorId: selectedDoctor,
      date,
      time: t,
    }));
    await fetch("/api/schedules", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ items }),
    });
    await loadSlots(selectedDoctor);
  }

  async function removeSlot(id: string) {
    await fetch(`/api/schedules?id=${id}`, { method: "DELETE" });
    if (selectedDoctor) await loadSlots(selectedDoctor);
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Manage Schedules</h1>
        <p className="text-slate-500">
          Create and manage appointment slots for each doctor.
        </p>
      </div>

      {/* Doctor selector */}
      <div className="card p-5">
        <label className="label">Select Doctor</label>
        <select
          className="input"
          value={selectedDoctor}
          onChange={(e) => setSelectedDoctor(e.target.value)}
        >
          {doctors.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name} — {d.specialty}
            </option>
          ))}
        </select>
      </div>

      {/* Add slot form */}
      <form onSubmit={addSlot} className="card space-y-4 p-6">
        <h2 className="font-bold text-slate-900">Add a Slot</h2>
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
              required
            />
          </div>
        </div>
        {error && (
          <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        )}
        <div className="flex flex-wrap gap-3">
          <button type="submit" className="btn-primary">
            Add Slot
          </button>
          <button type="button" onClick={generateDay} className="btn-secondary">
            Generate full day ({DEFAULT_TIMES.length} slots)
          </button>
        </div>
      </form>

      {/* Slots list */}
      <div className="card overflow-hidden">
        <div className="border-b border-slate-100 px-6 py-4">
          <h2 className="font-bold text-slate-900">
            Scheduled Slots ({slots.length})
          </h2>
        </div>
        {!selectedDoctor ? (
          <p className="p-6 text-sm text-slate-500">Select a doctor.</p>
        ) : loading ? (
          <p className="p-6 text-sm text-slate-500">Loading...</p>
        ) : slots.length === 0 ? (
          <p className="p-6 text-sm text-slate-500">
            No slots yet. Add some above or generate a full day.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {dates.map((d) => (
              <div key={d} className="px-6 py-4">
                <p className="mb-2 text-sm font-semibold text-slate-700">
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
                            : "border border-slate-200 bg-white text-slate-700"
                        }`}
                      >
                        {s.time}
                        {s.booked ? (
                          <span className="text-xs">booked</span>
                        ) : (
                          <button
                            onClick={() => removeSlot(s.id)}
                            className="text-slate-400 hover:text-red-600"
                            aria-label="delete slot"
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
