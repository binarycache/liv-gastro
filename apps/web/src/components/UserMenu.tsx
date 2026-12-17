"use client";

import Link from "next/link";
import { useSession, signOut } from "next-auth/react";

function roleLabel(role?: string) {
  if (role === "ADMIN") return "Admin";
  if (role === "DOCTOR") return "Doctor";
  return "Patient";
}

function avatarInitials(name?: string | null) {
  if (!name?.trim()) return "?";
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function UserMenu() {
  const { data: session, status } = useSession();

  if (status === "loading") {
    return (
      <div className="flex items-center gap-2">
        <div className="h-9 w-9 animate-pulse rounded-full bg-slate-100" />
        <div className="hidden h-8 w-16 animate-pulse rounded-lg bg-slate-100 sm:block" />
      </div>
    );
  }

  if (!session) {
    return (
      <div className="flex items-center gap-2">
        <Link
          href="/login"
          className="rounded-lg px-3 py-2 text-sm font-semibold text-brand-600 transition hover:bg-slate-50"
        >
          Log in
        </Link>
        <Link href="/register" className="btn-primary !px-3.5 !py-2">
          Sign up
        </Link>
      </div>
    );
  }

  const role = session.user.role;
  const staff = role === "ADMIN" || role === "DOCTOR";

  return (
    <div className="flex items-center gap-2 sm:gap-3">
      {staff && (
        <Link href="/admin" className="btn-primary !px-3.5 !py-2">
          Dashboard
        </Link>
      )}
      <div className="flex items-center gap-2.5 rounded-full border border-slate-200 bg-white py-1 pl-1 pr-2.5 shadow-sm sm:pr-3">
        <div
          className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-600 text-xs font-bold text-white"
          aria-hidden
        >
          {avatarInitials(session.user.name)}
        </div>
        <div className="hidden min-w-0 sm:block">
          <p className="max-w-[9rem] truncate text-sm font-semibold leading-tight text-brand-600">
            {session.user.name}
          </p>
          <p className="text-[11px] leading-tight text-[var(--lg-body)]">
            {roleLabel(role)}
          </p>
        </div>
      </div>
      <button
        type="button"
        onClick={() => signOut({ callbackUrl: "/" })}
        className="rounded-lg px-2.5 py-2 text-sm font-medium text-[var(--lg-body)] transition hover:bg-slate-50 hover:text-brand-600"
      >
        Log out
      </button>
    </div>
  );
}
