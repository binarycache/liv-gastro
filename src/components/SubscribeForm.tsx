"use client";

import { useState } from "react";
import { useSession } from "next-auth/react";
import Link from "next/link";
import type { Plan } from "@/lib/types";
import { formatCurrency, formatDate } from "@/lib/format";

export default function SubscribeForm({ plans }: { plans: Plan[] }) {
  const { data: session, status } = useSession();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [done, setDone] = useState<{ plan: Plan; endDate: string } | null>(
    null
  );

  async function subscribe(plan: Plan) {
    setError("");
    setBusy(plan.id);
    try {
      const res = await fetch("/api/subscriptions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          planId: plan.id,
          planName: plan.name,
          price: plan.price,
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? "Subscription failed.");
      }
      const data = await res.json();
      setDone({ plan, endDate: data.endDate });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Subscription failed.");
    } finally {
      setBusy(null);
    }
  }

  if (status === "loading") {
    return <div className="card p-8 text-center text-slate-500">Loading...</div>;
  }

  if (!session) {
    return (
      <div className="card p-8 text-center">
        <h3 className="text-lg font-bold text-slate-900">
          Log in to subscribe
        </h3>
        <p className="mt-2 text-slate-500">
          Create a patient account to activate a yearly health plan.
        </p>
        <Link
          href={`/login?callbackUrl=${encodeURIComponent("/subscriptions")}`}
          className="btn-primary mt-5"
        >
          Log in / Sign up
        </Link>
      </div>
    );
  }

  return (
    <>
      <div className="grid gap-6 md:grid-cols-2">
        {plans.map((p) => {
          const popular = p.highlights.includes("Most Popular");
          return (
            <div
              key={p.id}
              className={`card flex flex-col p-6 ${
                popular ? "ring-2 ring-brand-500" : ""
              }`}
            >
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
                onClick={() => subscribe(p)}
                className={popular ? "btn-primary mt-6" : "btn-secondary mt-6"}
                disabled={busy === p.id}
              >
                {busy === p.id ? "Processing..." : "Subscribe Now"}
              </button>
            </div>
          );
        })}
      </div>

      {error && (
        <p className="mt-6 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}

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
    </>
  );
}
