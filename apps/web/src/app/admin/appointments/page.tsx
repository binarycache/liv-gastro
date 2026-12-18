"use client";

import { useEffect, useState } from "react";
import type { Appointment, Doctor } from "@/lib/types";
import { formatDate, initials } from "@/lib/format";

const statusStyles: Record<string, string> = {
  pending: "bg-amber-100 text-amber-700",
  confirmed: "bg-teal-100 text-teal-700",
  cancelled: "bg-red-100 text-red-700",
  completed: "bg-sky-100 text-sky-700",
  "no-show": "bg-slate-200 text-slate-700",
};

/** The statuses the clinic can still act on; every other status is final. */
const LIVE_STATUSES = ["pending", "confirmed"];

export default function AdminAppointmentsPage() {
  const [appts, setAppts] = useState<Appointment[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load() {
    setLoading(true);
    const [aRes, dRes] = await Promise.all([
      fetch("/api/appointments", { cache: "no-store" }),
      fetch("/api/doctors", { cache: "no-store" }),
    ]);
    setAppts(await aRes.json());
    setDoctors(await dRes.json());
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, []);

  async function setStatus(id: string, status: string) {
    setError("");
    try {
      const res = await fetch("/api/appointments", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error ?? "The appointment could not be changed.");
      }
    } catch {
      setError("The appointment could not be changed. Check your connection.");
    }
    await load();
  }

  const doctorMap = new Map(doctors.map((d) => [d.id, d]));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Appointments</h1>
        <p className="text-slate-500">
          Review and manage all patient appointments.
        </p>
      </div>

      {error && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}

      <div className="card overflow-hidden">
        {loading ? (
          <p className="p-6 text-sm text-slate-500">Loading...</p>
        ) : appts.length === 0 ? (
          <p className="p-6 text-sm text-slate-500">No appointments yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase text-slate-400">
                <tr>
                  <th className="px-6 py-3 font-medium">Patient</th>
                  <th className="px-6 py-3 font-medium">Doctor</th>
                  <th className="px-6 py-3 font-medium">Schedule</th>
                  <th className="px-6 py-3 font-medium">Status</th>
                  <th className="px-6 py-3 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {appts.map((a) => {
                  const doctor = doctorMap.get(a.doctorId);
                  return (
                    <tr key={a.id} className="align-top">
                      <td className="px-6 py-4">
                        <p className="font-medium text-slate-900">
                          {a.patientName}
                        </p>
                        <p className="text-xs text-slate-500">
                          {a.patientEmail}
                        </p>
                        <p className="text-xs text-slate-500">
                          {a.patientPhone}
                        </p>
                      </td>
                      <td className="px-6 py-4">
                        {doctor && (
                          <div className="flex items-center gap-2">
                            <div
                              className="flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold text-white"
                              style={{ backgroundColor: doctor.imageColor }}
                            >
                              {initials(doctor.name)}
                            </div>
                            <div>
                              <p className="font-medium text-slate-900">
                                {doctor.name}
                              </p>
                              <p className="text-xs text-slate-500">
                                {doctor.specialty}
                              </p>
                            </div>
                          </div>
                        )}
                      </td>
                      <td className="px-6 py-4 text-slate-600">
                        {a.reason || "—"}
                      </td>
                      <td className="px-6 py-4">
                        <span
                          className={`badge capitalize ${
                            statusStyles[a.status] ??
                            "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {a.status}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        {LIVE_STATUSES.includes(a.status) ? (
                          <div className="flex flex-wrap gap-1.5">
                            <button
                              onClick={() => setStatus(a.id, "confirmed")}
                              className="rounded-md bg-teal-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-teal-700"
                            >
                              Confirm
                            </button>
                            <button
                              onClick={() => setStatus(a.id, "cancelled")}
                              className="rounded-md bg-red-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-red-700"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">Final</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
