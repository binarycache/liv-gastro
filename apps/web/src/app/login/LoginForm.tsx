"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import GoogleAuthButton from "@/components/GoogleAuthButton";
import { safeCallbackUrl } from "@/lib/safe-callback";

type Props = {
  googleEnabled: boolean;
  /** A plain message the page shows at first, for a sign-in that was sent back here. */
  notice?: string;
};

export default function LoginForm({ googleEnabled, notice }: Props) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(notice ?? "");
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    // Only a path on this site is followed; anything else goes to the
    // after-login page, which sends staff to /admin and patients to /appointments.
    const callbackUrl = safeCallbackUrl(
      new URLSearchParams(window.location.search).get("callbackUrl")
    );
    const res = await signIn("credentials", {
      email,
      password,
      redirect: false,
    });
    setLoading(false);
    if (res?.error) {
      setError("Invalid email or password.");
      return;
    }

    router.push(callbackUrl);
    router.refresh();
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center px-4 py-12">
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 70% 50% at 15% 20%, rgba(57,202,187,0.18), transparent 55%), radial-gradient(ellipse 60% 45% at 90% 80%, rgba(0,44,93,0.10), transparent 50%), #f4f8fb",
        }}
      />
      <div className="relative w-full max-w-md">
        <Link href="/" className="mb-8 flex flex-col items-center gap-3">
          <Image
            src="/brand/livgastro-logo.png"
            alt="LivGastro Diabetes Care"
            width={56}
            height={56}
            className="h-14 w-14 rounded-full object-cover shadow-sm ring-2 ring-white"
            priority
          />
          <span className="text-2xl font-bold tracking-tight text-brand-600">
            LivGastro
          </span>
        </Link>

        <div className="card p-8 shadow-md shadow-slate-200/60">
          <h1 className="text-2xl font-bold tracking-tight text-brand-600">
            Welcome back
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-[var(--lg-body)]">
            Sign in to book visits, manage appointments, or open the clinic
            dashboard.
          </p>

          {googleEnabled && (
            <div className="mt-6 space-y-2">
              <GoogleAuthButton mode="signin" />
              <p className="text-center text-xs text-[var(--lg-placeholder)]">
                New here? Google will create your patient account.
              </p>
            </div>
          )}

          {googleEnabled && (
            <div className="my-5 flex items-center gap-3 text-[11px] font-medium uppercase tracking-wider text-[var(--lg-placeholder)]">
              <span className="h-px flex-1 bg-slate-200" />
              or email
              <span className="h-px flex-1 bg-slate-200" />
            </div>
          )}

          <form
            onSubmit={submit}
            className={`space-y-4 ${googleEnabled ? "" : "mt-6"}`}
          >
            <div>
              <label className="label" htmlFor="email">
                Email
              </label>
              <input
                id="email"
                type="email"
                autoComplete="email"
                className="input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                placeholder="you@example.com"
              />
            </div>
            <div>
              <label className="label" htmlFor="password">
                Password
              </label>
              <input
                id="password"
                type="password"
                autoComplete="current-password"
                className="input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                placeholder="••••••••"
              />
            </div>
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
              className="btn-primary w-full !py-3"
              disabled={loading}
            >
              {loading ? "Signing in…" : "Sign in with email"}
            </button>
          </form>

          <p className="mt-4 text-center text-sm leading-relaxed text-[var(--lg-body)]">
            By continuing you agree to the{" "}
            <Link
              href="/terms"
              className="font-medium text-teal-700 underline hover:text-teal-800"
            >
              Terms
            </Link>{" "}
            and{" "}
            <Link
              href="/privacy"
              className="font-medium text-teal-700 underline hover:text-teal-800"
            >
              Privacy Policy
            </Link>
            .
          </p>

          <p className="mt-6 text-center text-sm text-[var(--lg-body)]">
            New patient?{" "}
            <Link
              href="/register"
              className="font-semibold text-teal-600 hover:text-teal-700"
            >
              Create an account
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
