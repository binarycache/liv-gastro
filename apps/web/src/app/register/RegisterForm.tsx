"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import GoogleAuthButton from "@/components/GoogleAuthButton";

type Props = {
  googleEnabled: boolean;
};

export default function RegisterForm({ googleEnabled }: Props) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, phone, password }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? "Registration failed.");
      }
      const signInRes = await signIn("credentials", {
        email,
        password,
        redirect: false,
      });
      if (signInRes?.error) {
        setError("Account created. Please log in.");
        router.push("/login");
        return;
      }
      router.push("/appointments");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registration failed.");
    } finally {
      setLoading(false);
    }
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
            Create your account
          </h1>
          {googleEnabled && (
            <p className="mt-1.5 text-sm leading-relaxed text-[var(--lg-body)]">
              Sign up with Google in one tap, or use email. Returning patients can
              use the same Google account to sign in.
            </p>
          )}

          {googleEnabled && (
            <div className="mt-6 space-y-2">
              <GoogleAuthButton mode="signup" />
              <p className="text-center text-xs text-[var(--lg-placeholder)]">
                Already registered with Google? This signs you in too.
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
              <label className="label" htmlFor="name">
                Full name
              </label>
              <input
                id="name"
                autoComplete="name"
                className="input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                placeholder="Your name"
              />
            </div>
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
              <label className="label" htmlFor="phone">
                Phone{" "}
                <span className="font-normal text-[var(--lg-placeholder)]">(optional)</span>
              </label>
              <input
                id="phone"
                type="tel"
                autoComplete="tel"
                className="input"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
              />
            </div>
            <div>
              <label className="label" htmlFor="password">
                Password
              </label>
              <input
                id="password"
                type="password"
                autoComplete="new-password"
                className="input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={6}
                placeholder="At least 6 characters"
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
              {loading ? "Creating account…" : "Sign up with email"}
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
            Already have an account?{" "}
            <Link
              href="/login"
              className="font-semibold text-teal-600 hover:text-teal-700"
            >
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
