"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import UserMenu from "./UserMenu";

const publicLinks = [
  { href: "/", label: "Home" },
  { href: "/doctors", label: "Doctors" },
  { href: "/subscriptions", label: "Health Plans" },
];

export default function Navbar() {
  const pathname = usePathname();
  const { data: session } = useSession();

  const links = session
    ? [...publicLinks, { href: "/appointments", label: "Appointments" }]
    : publicLinks;

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
        <Link href="/" className="flex shrink-0 items-center gap-2.5">
          <Image
            src="/brand/livgastro-logo.png"
            alt="LivGastro Diabetes Care"
            width={36}
            height={36}
            className="h-9 w-9 rounded-full object-cover"
            priority
          />
          <span className="text-lg font-bold tracking-tight text-brand-600">
            LivGastro
          </span>
        </Link>

        <nav className="hidden items-center gap-0.5 md:flex">
          {links.map((l) => {
            const active =
              l.href === "/"
                ? pathname === "/"
                : pathname === l.href || pathname.startsWith(`${l.href}/`);
            return (
              <Link
                key={l.href}
                href={l.href}
                className={`rounded-lg px-3 py-2 text-sm font-medium transition ${
                  active
                    ? "bg-teal-50 text-teal-700"
                    : "text-[var(--lg-body)] hover:bg-slate-50 hover:text-brand-600"
                }`}
              >
                {l.label}
              </Link>
            );
          })}
        </nav>

        <UserMenu />
      </div>

      <nav className="flex items-center gap-1 overflow-x-auto px-4 pb-2.5 md:hidden">
        {links.map((l) => {
          const active =
            l.href === "/"
              ? pathname === "/"
              : pathname === l.href || pathname.startsWith(`${l.href}/`);
          return (
            <Link
              key={l.href}
              href={l.href}
              className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                active
                  ? "bg-teal-50 text-teal-700"
                  : "text-[var(--lg-body)] hover:bg-slate-50"
              }`}
            >
              {l.label}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
