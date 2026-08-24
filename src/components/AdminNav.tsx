import Link from "next/link";

const links = [
  { href: "/admin", label: "Dashboard" },
  { href: "/admin/doctors", label: "Doctors" },
  { href: "/admin/schedules", label: "Schedules" },
  { href: "/admin/appointments", label: "Appointments" },
  { href: "/admin/subscribers", label: "Subscribers" },
  { href: "/admin/register", label: "Add User" },
];

export default function AdminNav() {
  return (
    <nav className="flex items-center gap-1 overflow-x-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-sm">
      {links.map((l) => (
        <Link
          key={l.href}
          href={l.href}
          className="whitespace-nowrap rounded-lg px-3.5 py-2 text-sm font-medium text-slate-600 transition hover:bg-brand-50 hover:text-brand-700"
        >
          {l.label}
        </Link>
      ))}
    </nav>
  );
}
