"use client";

import { useEffect, useState } from "react";
import { SPECIALTIES, type Doctor, type Specialty } from "@/lib/types";
import { formatCurrency, initials } from "@/lib/format";

const PALETTE = [
  "#338cff",
  "#11a887",
  "#f59e0b",
  "#8b5cf6",
  "#ef4444",
  "#0ea5e9",
  "#ec4899",
  "#14b8a6",
];

interface FormState {
  name: string;
  specialty: Specialty;
  bio: string;
  experienceYears: string;
  qualifications: string;
  fee: string;
  imageColor: string;
}

const empty: FormState = {
  name: "",
  specialty: SPECIALTIES[0],
  bio: "",
  experienceYears: "",
  qualifications: "",
  fee: "",
  imageColor: PALETTE[0],
};

export default function AdminDoctorsPage() {
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState<FormState>(empty);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function load() {
    setLoading(true);
    const res = await fetch("/api/doctors", { cache: "no-store" });
    setDoctors(await res.json());
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, []);

  function startEdit(d: Doctor) {
    setEditingId(d.id);
    setForm({
      name: d.name,
      specialty: d.specialty,
      bio: d.bio,
      experienceYears: String(d.experienceYears),
      qualifications: d.qualifications,
      fee: String(d.fee),
      imageColor: d.imageColor,
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function reset() {
    setForm(empty);
    setEditingId(null);
    setError("");
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!form.name.trim()) {
      setError("Name is required.");
      return;
    }
    setSaving(true);
    const payload = {
      name: form.name,
      specialty: form.specialty,
      bio: form.bio,
      experienceYears: Number(form.experienceYears) || 0,
      qualifications: form.qualifications,
      fee: Number(form.fee) || 0,
      imageColor: form.imageColor,
    };
    try {
      if (editingId) {
        await fetch(`/api/doctors/${editingId}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
      } else {
        await fetch("/api/doctors", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
      }
      reset();
      await load();
    } catch {
      setError("Something went wrong.");
    } finally {
      setSaving(false);
    }
  }

  async function remove(id: string) {
    if (!confirm("Delete this doctor and all their schedules?")) return;
    await fetch(`/api/doctors/${id}`, { method: "DELETE" });
    if (editingId === id) reset();
    await load();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Manage Doctors</h1>
        <p className="text-slate-500">
          Add, edit, and remove doctors from the clinic.
        </p>
      </div>

      {/* Form */}
      <form onSubmit={submit} className="card space-y-4 p-6">
        <div className="flex items-center justify-between">
          <h2 className="font-bold text-slate-900">
            {editingId ? "Edit Doctor" : "Add New Doctor"}
          </h2>
          {editingId && (
            <button type="button" onClick={reset} className="text-sm text-slate-500 hover:text-slate-700">
              Cancel edit
            </button>
          )}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label">Name</label>
            <input
              className="input"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Dr. Jane Doe"
              required
            />
          </div>
          <div>
            <label className="label">Specialty</label>
            <select
              className="input"
              value={form.specialty}
              onChange={(e) =>
                setForm({ ...form, specialty: e.target.value as Specialty })
              }
            >
              {SPECIALTIES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Qualifications</label>
            <input
              className="input"
              value={form.qualifications}
              onChange={(e) =>
                setForm({ ...form, qualifications: e.target.value })
              }
              placeholder="MBBS, MD"
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="label">Experience (yrs)</label>
              <input
                className="input"
                type="number"
                min="0"
                value={form.experienceYears}
                onChange={(e) =>
                  setForm({ ...form, experienceYears: e.target.value })
                }
                placeholder="10"
              />
            </div>
            <div>
              <label className="label">Fee (₹)</label>
              <input
                className="input"
                type="number"
                min="0"
                value={form.fee}
                onChange={(e) => setForm({ ...form, fee: e.target.value })}
                placeholder="80"
              />
            </div>
          </div>
        </div>
        <div>
          <label className="label">Bio</label>
          <textarea
            className="input min-h-[70px]"
            value={form.bio}
            onChange={(e) => setForm({ ...form, bio: e.target.value })}
            placeholder="Short description of the doctor's expertise."
          />
        </div>
        <div>
          <label className="label">Avatar Color</label>
          <div className="flex flex-wrap gap-2">
            {PALETTE.map((c) => (
              <button
                type="button"
                key={c}
                onClick={() => setForm({ ...form, imageColor: c })}
                className={`h-8 w-8 rounded-full border-2 ${
                  form.imageColor === c
                    ? "border-slate-900"
                    : "border-transparent"
                }`}
                style={{ backgroundColor: c }}
                aria-label={`color ${c}`}
              />
            ))}
          </div>
        </div>
        {error && (
          <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        )}
        <button type="submit" className="btn-primary" disabled={saving}>
          {saving ? "Saving..." : editingId ? "Update Doctor" : "Add Doctor"}
        </button>
      </form>

      {/* List */}
      <div className="card overflow-hidden">
        <div className="border-b border-slate-100 px-6 py-4">
          <h2 className="font-bold text-slate-900">
            Doctors ({doctors.length})
          </h2>
        </div>
        {loading ? (
          <p className="p-6 text-sm text-slate-500">Loading...</p>
        ) : doctors.length === 0 ? (
          <p className="p-6 text-sm text-slate-500">No doctors yet.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {doctors.map((d) => (
              <div
                key={d.id}
                className="flex flex-wrap items-center gap-4 px-6 py-4"
              >
                <div
                  className="flex h-11 w-11 items-center justify-center rounded-full text-sm font-bold text-white"
                  style={{ backgroundColor: d.imageColor }}
                >
                  {initials(d.name)}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-slate-900">{d.name}</p>
                  <p className="text-sm text-slate-500">
                    {d.specialty} · {d.qualifications || "N/A"} ·{" "}
                    {formatCurrency(d.fee)}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => startEdit(d)}
                    className="btn-secondary !py-1.5 !px-3"
                  >
                    Edit
                  </button>
                  <button
                    onClick={() => remove(d.id)}
                    className="btn-danger !py-1.5 !px-3"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
