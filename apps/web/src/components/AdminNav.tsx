"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const allLinks = [
  { href: "/admin", label: "Dashboard", roles: ["ADMIN", "DOCTOR"] },
  { href: "/admin/doctors", label: "Doctors", roles: ["ADMIN"] },
  { href: "/admin/schedules", label: "Availability", roles: ["ADMIN", "DOCTOR"] },
  { href: "/admin/appointments", label: "Appointments", roles: ["ADMIN", "DOCTOR"] },
  { href: "/admin/subscribers", label: "Subscribers", roles: ["ADMIN"] },
  { href: "/admin/register", label: "Add User", roles: ["ADMIN"] },
];

export default function AdminNav({ role = "ADMIN" }: { role?: string }) {
  const pathname = usePathname();
  const links = allLinks.filter((l) => l.roles.includes(role));

  return (
    <nav className="flex items-center gap-1 overflow-x-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-sm">
      {links.map((l) => {
        const active =
          l.href === "/admin"
            ? pathname === "/admin"
            : pathname.startsWith(l.href);
        return (
          <Link
            key={l.href}
            href={l.href}
            className={`whitespace-nowrap rounded-lg px-3.5 py-2 text-sm font-medium transition ${
              active
                ? "bg-teal-400 text-brand-600"
                : "text-slate-600 hover:bg-brand-50 hover:text-brand-600"
            }`}
          >
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}
