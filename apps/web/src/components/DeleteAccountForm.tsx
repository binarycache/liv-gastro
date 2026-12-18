"use client";

import { useState } from "react";
import Link from "next/link";
import { signOut } from "next-auth/react";
import { ERASE_AFTER } from "@/lib/legal";

/** The erase date as the clinic's calendar day, for example "17 January 2027". */
function formatEraseDay(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
}

/**
 * The form on the delete account page, for a signed-in patient. An account
 * with a password asks for it again; a Google-only account has none, so it
 * ticks a box instead. On success it shows the erase date and signs out.
 */
export default function DeleteAccountForm({
  hasPassword,
}: {
  hasPassword: boolean;
}) {
  const [password, setPassword] = useState("");
  const [understood, setUnderstood] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [dueAt, setDueAt] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (loading) return;
    if (hasPassword && !password) {
      setError("Enter your password to confirm.");
      return;
    }
    setError("");
    setLoading(true);
    let res: Response;
    try {
      res = await fetch("/api/account/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
    } catch {
      setLoading(false);
      setError("Could not reach the server. Check your connection and try again.");
      return;
    }
    const data = (await res.json().catch(() => ({}))) as {
      error?: unknown;
      deletionDueAt?: unknown;
    };
    if (!res.ok) {
      setLoading(false);
      setError(
        res.status === 401 && typeof data.error === "string"
          ? data.error
          : "Something went wrong. Please try again."
      );
      return;
    }
    // The server has already ended every sign-in; this clears the cookie too.
    try {
      await signOut({ redirect: false });
    } catch {
      // Already signed out on the server: nothing more to clear.
    }
    setDueAt(typeof data.deletionDueAt === "string" ? data.deletionDueAt : "");
    setLoading(false);
  }

  if (dueAt !== null) {
    const day = formatEraseDay(dueAt);
    return (
      <div
        role="status"
        className="rounded-xl border border-teal-200 bg-teal-50 p-5 text-teal-900"
      >
        <p className="font-semibold">Deletion requested</p>
        <p className="mt-1 text-sm leading-relaxed">
          {day
            ? `Your account will be erased on ${day}.`
            : `Your account will be erased in ${ERASE_AFTER}.`}{" "}
          Sign in before then to keep it. You have been signed out.
        </p>
        <Link href="/" className="btn-secondary mt-4">
          Back to home
        </Link>
      </div>
    );
  }

  const ready = hasPassword ? true : understood;

  return (
    <form onSubmit={submit} className="space-y-4">
      {hasPassword ? (
        <div>
          <label className="label" htmlFor="delete-password">
            Enter your password to confirm
          </label>
          <input
            id="delete-password"
            type="password"
            autoComplete="current-password"
            className="input"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            disabled={loading}
          />
        </div>
      ) : (
        <label className="flex items-start gap-3 text-sm text-brand-600">
          <input
            type="checkbox"
            className="mt-0.5 h-4 w-4"
            checked={understood}
            onChange={(e) => setUnderstood(e.target.checked)}
            disabled={loading}
          />
          <span>
            I understand that my account will be erased in {ERASE_AFTER} unless
            I sign in again before then.
          </span>
        </label>
      )}
      {error && (
        <p
          role="alert"
          className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700"
        >
          {error}
        </p>
      )}
      <button
        type="submit"
        className="btn-danger w-full !py-3 disabled:opacity-50"
        disabled={loading || !ready}
      >
        {loading ? "Deleting…" : "Delete my account"}
      </button>
    </form>
  );
}
