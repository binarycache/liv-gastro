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
  const [done, setDone] = useState<{
    plan: Plan;
    status: string;
    endDate: string;
  } | null>(null);

  async function subscribe(plan: Plan) {
    setError("");
    setBusy(plan.id);
    try {
      const res = await fetch("/api/subscriptions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planId: plan.id }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? "Subscription failed.");
      }
      const data = await res.json();
      setDone({
        plan,
        status: typeof data.status === "string" ? data.status : "pending",
        endDate: data.endDate,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Subscription failed.");
    } finally {
      setBusy(null);
    }
  }

  if (status === "loading") {
    return (
      <div className="card p-8 text-center text-[var(--lg-body)]">
        Loading plans…
      </div>
    );
  }

  const loggedIn = Boolean(session);

  return (
    <>
      <div className="grid gap-6 md:grid-cols-2">
        {plans.map((p) => {
          const popular = p.highlights.includes("Most Popular");
          return (
            <div
              key={p.id}
              className={`card relative flex flex-col p-6 ${
                popular ? "ring-2 ring-teal-400" : ""
              }`}
            >
              {popular && (
                <span className="absolute -top-3 left-1/2 -translate-x-1/2 badge bg-teal-400 text-brand-600">
                  Most Popular
                </span>
              )}
              <div className="text-center">
                <h3 className="text-lg font-bold text-brand-600">{p.name}</h3>
                <p className="mt-1.5 text-sm text-[var(--lg-body)]">
                  {p.description}
                </p>
                <div className="mt-4 flex items-baseline justify-center gap-1">
                  <span className="text-4xl font-bold text-brand-600">
                    {formatCurrency(p.price)}
                  </span>
                  <span className="text-sm text-[var(--lg-body)]">/year</span>
                </div>
              </div>
              <ul className="mt-5 flex-1 space-y-2.5">
                {p.features.map((f) => (
                  <li
                    key={f}
                    className="flex items-start gap-2 text-sm text-[var(--lg-body)]"
                  >
                    <svg
                      className="mt-0.5 h-4 w-4 shrink-0 text-teal-500"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth={2.5}
                      aria-hidden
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
              {loggedIn ? (
                <button
                  type="button"
                  onClick={() => subscribe(p)}
                  className={
                    popular ? "btn-primary mt-6" : "btn-secondary mt-6"
                  }
                  disabled={busy === p.id}
                >
                  {busy === p.id ? "Processing…" : "Subscribe now"}
                </button>
              ) : (
                <Link
                  href={`/login?callbackUrl=${encodeURIComponent("/subscriptions")}`}
                  className={
                    popular
                      ? "btn-primary mt-6 text-center"
                      : "btn-secondary mt-6 text-center"
                  }
                >
                  Sign in to subscribe
                </Link>
              )}
            </div>
          );
        })}
      </div>

      {error && (
        <p
          role="alert"
          className="mt-6 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700"
        >
          {error}
        </p>
      )}

      {done && (
        <div className="card mt-8 border-teal-200 bg-teal-50 p-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-teal-500 text-white">
              {done.status === "active" ? (
                <svg
                  className="h-5 w-5"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2.5}
                  aria-hidden
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M5 13l4 4L19 7"
                  />
                </svg>
              ) : (
                <svg
                  className="h-5 w-5"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                  aria-hidden
                >
                  <circle cx="12" cy="12" r="9" />
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M12 7v5l3 2"
                  />
                </svg>
              )}
            </div>
            <div>
              <h3 className="font-bold text-brand-600">
                {done.status === "active"
                  ? "Subscription active"
                  : "Request received"}
              </h3>
              {done.status === "active" ? (
                <p className="text-sm text-teal-800">
                  {done.plan.name} is active until {formatDate(done.endDate)}.
                </p>
              ) : (
                <p className="text-sm text-teal-800">
                  Request received. The clinic will confirm your plan.{" "}
                  {done.plan.name} is pending at{" "}
                  {formatCurrency(done.plan.price)}/year.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
