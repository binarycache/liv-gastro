"use client";

import { useState } from "react";
import type { Plan } from "@/lib/types";
import { formatCurrency, formatDate } from "@/lib/format";

export default function SubscribeForm({
  plans,
}: {
  plans: Plan[];
}) {
  const [open, setOpen] = useState<Plan | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState<{ plan: Plan; endDate: string } | null>(
    null
  );

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!open) return;
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/subscriptions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          planId: open.id,
          planName: open.name,
          patientName: name,
          patientEmail: email,
          patientPhone: phone,
          price: open.price,
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? "Subscription failed.");
      }
      const data = await res.json();
      setDone({ plan: open, endDate: data.endDate });
      setOpen(null);
      setName("");
      setEmail("");
      setPhone("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Subscription failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <div className="grid gap-6 md:grid-cols-2">
        {plans.map((p) => (
          <div key={p.id} className="card flex flex-col p-6">
            <div className="flex items-start justify-between">
              <h3 className="text-lg font-bold text-slate-900">{p.name}</h3>
              <div className="flex gap-1.5">
                {p.highlights.map((h) => (
                  <span key={h} className="badge bg-teal-100 text-teal-700">
                    {h}
                  </span>
                ))}
              </div>
            </div>
            <p className="mt-1.5 text-sm text-slate-500">{p.description}</p>
            <div className="mt-4 flex items-baseline gap-1">
              <span className="text-4xl font-bold text-slate-900">
                {formatCurrency(p.price)}
              </span>
              <span className="text-sm text-slate-500">/year</span>
            </div>
            <ul className="mt-5 flex-1 space-y-2.5">
              {p.features.map((f) => (
                <li
                  key={f}
                  className="flex items-start gap-2 text-sm text-slate-600"
                >
                  <svg
                    className="mt-0.5 h-4 w-4 shrink-0 text-teal-500"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2.5}
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M5 13l4 4L19 7"
                    />
                  </svg>
                  {f}
                </li>
              ))}
            </ul>
            <button
              onClick={() => {
                setOpen(p);
                setDone(null);
              }}
              className="btn-primary mt-6"
            >
              Subscribe Now
            </button>
          </div>
        ))}
      </div>

      {done && (
        <div className="mt-8 card border-teal-200 bg-teal-50 p-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-teal-600 text-white">
              <svg
                className="h-5 w-5"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2.5}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M5 13l4 4L19 7"
                />
              </svg>
            </div>
            <div>
              <h3 className="font-bold text-teal-900">
                Subscription activated!
              </h3>
              <p className="text-sm text-teal-700">
                {done.plan.name} is active until {formatDate(done.endDate)}.
              </p>
            </div>
          </div>
        </div>
      )}

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          onClick={() => setOpen(null)}
        >
          <div
            className="w-full max-w-md card p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  Subscribe to {open.name}
                </h3>
                <p className="text-sm text-slate-500">
                  {formatCurrency(open.price)}/year — billed annually
                </p>
              </div>
              <button
                onClick={() => setOpen(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                ✕
              </button>
            </div>
            <form onSubmit={submit} className="mt-5 space-y-4">
              <div>
                <label className="label" htmlFor="s-name">
                  Full Name
                </label>
                <input
                  id="s-name"
                  className="input"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="label" htmlFor="s-phone">
                  Phone
                </label>
                <input
                  id="s-phone"
                  className="input"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="label" htmlFor="s-email">
                  Email
                </label>
                <input
                  id="s-email"
                  type="email"
                  className="input"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
              {error && (
                <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
                  {error}
                </p>
              )}
              <button
                type="submit"
                className="btn-primary w-full"
                disabled={loading}
              >
                {loading
                  ? "Processing..."
                  : `Pay ${formatCurrency(open.price)} & Subscribe`}
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
