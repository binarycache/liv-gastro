"use client";

import Link from "next/link";
import { useSession, signOut } from "next-auth/react";

export default function UserMenu() {
  const { data: session, status } = useSession();

  if (status === "loading") {
    return <div className="h-9 w-20 animate-pulse rounded-lg bg-slate-100" />;
  }

  if (!session) {
    return (
      <div className="flex items-center gap-2">
        <Link href="/login" className="btn-secondary !py-2 !px-3.5">
          Log in
        </Link>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-3">
      {session.user.role === "ADMIN" ? (
        <Link href="/admin" className="btn-primary !py-2 !px-3.5">
          Dashboard
        </Link>
      ) : (
        <Link
          href="/appointments"
          className="hidden text-sm font-medium text-slate-600 hover:text-slate-900 sm:inline"
        >
          My Appointments
        </Link>
      )}
      <div className="hidden text-right sm:block">
        <p className="text-sm font-semibold leading-tight text-slate-900">
          {session.user.name}
        </p>
        <p className="text-xs leading-tight text-slate-400">
          {session.user.role === "ADMIN" ? "Admin" : "Patient"}
        </p>
      </div>
      <button
        onClick={() => signOut({ callbackUrl: "/" })}
        className="btn-secondary !py-2 !px-3.5"
      >
        Log out
      </button>
    </div>
  );
}
