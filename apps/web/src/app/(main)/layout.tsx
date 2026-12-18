import Link from "next/link";
import Navbar from "@/components/Navbar";

export default function MainLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div>
      <Navbar />
      <main className="mx-auto max-w-6xl px-4 py-8">{children}</main>
      <footer className="border-t border-slate-200/80 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-7 text-sm text-[var(--lg-body)] sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-1">
            <p className="font-medium text-brand-600">LivGastro Diabetes Care</p>
            <p>Book appointments and health plans · Lucknow</p>
          </div>
          <nav aria-label="Legal" className="flex flex-wrap gap-x-5 gap-y-1">
            <Link href="/privacy" className="hover:text-brand-600 hover:underline">
              Privacy
            </Link>
            <Link href="/terms" className="hover:text-brand-600 hover:underline">
              Terms
            </Link>
            <Link
              href="/delete-account"
              className="hover:text-brand-600 hover:underline"
            >
              Delete account
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
