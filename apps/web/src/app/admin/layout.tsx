import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getRequestUser } from "@/lib/mobile-auth";
import { isStaff } from "@/lib/roles";
import AdminNav from "@/components/AdminNav";
import LogoutButton from "@/components/LogoutButton";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // The middleware only reads the cookie; who the person is now, and their
  // role, come from the database through the one sign-in check.
  const user = await getRequestUser();
  if (!user) redirect("/login?callbackUrl=/admin");
  if (!isStaff(user.role)) redirect("/");
  const role = user.role;

  return (
    <div className="min-h-screen bg-[var(--lg-surface-muted)]">
      <header className="border-b border-slate-200/80 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3.5">
          <div className="flex items-center gap-3">
            <Image
              src="/brand/livgastro-logo.png"
              alt="LivGastro Diabetes Care"
              width={44}
              height={44}
              className="h-11 w-11 rounded-full object-cover"
              priority
            />
            <div>
              <p className="text-sm font-bold leading-tight text-brand-600">
                LivGastro Admin
              </p>
              <p className="text-xs leading-tight text-slate-500">
                {user.name ? `${user.name} · ${role}` : "Clinic management"}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Link href="/" className="btn-secondary !px-3.5 !py-2">
              View site
            </Link>
            <LogoutButton />
          </div>
        </div>
      </header>
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-8">
        <AdminNav role={role} />
        {children}
      </div>
    </div>
  );
}
