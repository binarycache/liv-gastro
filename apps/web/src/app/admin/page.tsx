import Link from "next/link";
import { redirect } from "next/navigation";
import { getRequestUser } from "@/lib/mobile-auth";
import { isStaff } from "@/lib/roles";
import { store } from "@/lib/store";
import { formatDate, initials } from "@/lib/format";

export default async function AdminDashboardPage() {
  // The middleware is only a first filter (it reads the cookie, not the row):
  // the page asks the one sign-in check itself before it reads clinic data.
  const user = await getRequestUser();
  if (!user) redirect("/login?callbackUrl=/admin");
  if (!isStaff(user.role)) redirect("/");

  const [doctors, appts, subs, slots] = await Promise.all([
    store.getDoctors(),
    store.getAppointments(),
    store.getSubscriptions(),
    store.getSlots(),
  ]);

  const availableSlots = slots.filter((s) => !s.booked).length;
  const revenue = subs.reduce((sum, s) => sum + s.price, 0);
  const slotCountByDoctor = new Map<string, number>();
  for (const s of slots) {
    slotCountByDoctor.set(s.doctorId, (slotCountByDoctor.get(s.doctorId) ?? 0) + 1);
  }

  const stats = [
    {
      label: "Total Doctors",
      value: doctors.length,
      href: "/admin/doctors",
      color: "bg-brand-50 text-brand-700",
    },
    {
      label: "Total Slots",
      value: slots.length,
      sub: `${availableSlots} available`,
      href: "/admin/schedules",
      color: "bg-teal-50 text-teal-700",
    },
    {
      label: "Appointments",
      value: appts.length,
      sub: `${appts.filter((a) => a.status === "confirmed").length} confirmed`,
      href: "/admin/appointments",
      color: "bg-amber-50 text-amber-700",
    },
    {
      label: "Active Subscribers",
      value: subs.length,
      sub: `₹${revenue} plan revenue`,
      href: "/admin/subscribers",
      color: "bg-violet-50 text-violet-700",
    },
  ];

  const doctorMap = new Map(doctors.map((d) => [d.id, d]));
  const recentAppts = [...appts]
    .sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    )
    .slice(0, 5);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Dashboard</h1>
        <p className="text-slate-500">Overview of your clinic operations.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((s) => (
          <Link
            key={s.label}
            href={s.href}
            className="card p-5 transition hover:shadow-md"
          >
            <div
              className={`inline-flex rounded-lg px-2.5 py-1 text-xs font-semibold ${s.color}`}
            >
              {s.label}
            </div>
            <div className="mt-3 text-3xl font-bold text-slate-900">
              {s.value}
            </div>
            {s.sub && (
              <div className="mt-1 text-sm text-slate-500">{s.sub}</div>
            )}
          </Link>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="card p-6">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-slate-900">Recent Appointments</h2>
            <Link
              href="/admin/appointments"
              className="text-sm font-semibold text-brand-600 hover:text-brand-700"
            >
              View all →
            </Link>
          </div>
          {recentAppts.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">No appointments yet.</p>
          ) : (
            <div className="mt-4 space-y-3">
              {recentAppts.map((a) => {
                const doctor = doctorMap.get(a.doctorId);
                return (
                  <div
                    key={a.id}
                    className="flex items-center gap-3 border-b border-slate-100 pb-3 last:border-0 last:pb-0"
                  >
                    {doctor && (
                      <div
                        className="flex h-9 w-9 items-center justify-center rounded-full text-xs font-bold text-white"
                        style={{ backgroundColor: doctor.imageColor }}
                      >
                        {initials(doctor.name)}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-slate-900">
                        {a.patientName}
                      </p>
                      <p className="truncate text-xs text-slate-500">
                        {doctor?.name ?? "Doctor"}
                      </p>
                    </div>
                    <span className="badge capitalize bg-slate-100 text-slate-600">
                      {a.status}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="card p-6">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-slate-900">Doctors & Slots</h2>
            <Link
              href="/admin/doctors"
              className="text-sm font-semibold text-brand-600 hover:text-brand-700"
            >
              Manage →
            </Link>
          </div>
          <div className="mt-4 space-y-3">
            {doctors.map((d) => (
              <div
                key={d.id}
                className="flex items-center justify-between gap-2 text-sm"
              >
                <span className="truncate font-medium text-slate-700">
                  {d.name}
                </span>
                <span className="hidden text-slate-500 sm:inline">
                  {d.specialty}
                </span>
                <span className="text-slate-400">
                  {slotCountByDoctor.get(d.id) ?? 0} slots
                </span>
              </div>
            ))}
          </div>
          <p className="mt-4 text-xs text-slate-400">
            All times {formatDate(new Date().toISOString().slice(0, 10))}
          </p>
        </div>
      </div>
    </div>
  );
}
