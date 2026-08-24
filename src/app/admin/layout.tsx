import Link from "next/link";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import AdminNav from "@/components/AdminNav";
import LogoutButton from "@/components/LogoutButton";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getServerSession(authOptions);
  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5">
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-lg font-bold text-white">
              +
            </span>
            <div>
              <p className="text-sm font-bold leading-tight text-slate-900">
                LivGastro Admin
              </p>
              <p className="text-xs leading-tight text-slate-400">
                {session?.user?.name
                  ? `Signed in as ${session.user.name}`
                  : "Clinic management dashboard"}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Link href="/" className="btn-secondary !py-2 !px-3.5">
              ← View Site
            </Link>
            <LogoutButton />
          </div>
        </div>
      </header>
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-8">
        <AdminNav />
        {children}
      </div>
    </div>
  );
}
