"use client";

import { useEffect } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";

export default function AfterLoginPage() {
  const { data: session, status } = useSession();
  const router = useRouter();

  useEffect(() => {
    if (status === "loading") return;
    if (status === "unauthenticated") {
      router.replace("/login");
      return;
    }
    const role = session?.user?.role;
    if (role === "ADMIN" || role === "DOCTOR") {
      router.replace("/admin");
    } else {
      router.replace("/appointments");
    }
  }, [status, session, router]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--lg-surface-muted)] text-sm text-slate-500">
      Signing you in…
    </div>
  );
}
