import Link from "next/link";
import { store } from "@/lib/store";
import PlanCard from "@/components/PlanCard";
import DoctorCard from "@/components/DoctorCard";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [plans, allDoctors, subs] = await Promise.all([
    store.getPlans(),
    store.getDoctors(),
    store.getSubscriptions(),
  ]);
  const doctors = allDoctors.slice(0, 4);

  return (
    <div className="space-y-14">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand-600 via-brand-700 to-teal-700 px-6 py-16 text-white sm:px-12">
        <div className="absolute -right-16 -top-16 h-64 w-64 rounded-full bg-white/10" />
        <div className="absolute -bottom-20 -left-10 h-72 w-72 rounded-full bg-white/10" />
        <div className="relative max-w-2xl">
          <span className="badge bg-white/20 text-white">
            Trusted healthcare, simplified
          </span>
          <h1 className="mt-4 text-4xl font-bold leading-tight sm:text-5xl">
            Book doctor appointments & yearly health plans
          </h1>
          <p className="mt-4 text-lg text-white/90">
            Connect with verified specialists across multiple disciplines.
            Subscribe to annual health checkup and vaccination plans for
            year-round peace of mind.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href="/doctors"
              className="inline-flex items-center justify-center rounded-lg bg-white px-5 py-3 text-sm font-semibold text-brand-700 shadow-sm transition hover:bg-brand-50"
            >
              Find a Doctor
            </Link>
            <Link
              href="/subscriptions"
              className="inline-flex items-center justify-center rounded-lg border border-white/40 bg-white/10 px-5 py-3 text-sm font-semibold text-white backdrop-blur transition hover:bg-white/20"
            >
              View Health Plans
            </Link>
          </div>
        </div>
      </section>

      {/* Stats */}
      <section className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {[
          { label: "Specialists", value: `${allDoctors.length}+` },
          { label: "Specialties", value: "8" },
          { label: "Health Plans", value: String(plans.length) },
          { label: "Subscribers", value: `${subs.length}+` },
        ].map((s) => (
          <div key={s.label} className="card p-5 text-center">
            <div className="text-3xl font-bold text-brand-600">{s.value}</div>
            <div className="mt-1 text-sm text-slate-500">{s.label}</div>
          </div>
        ))}
      </section>

      {/* Plans */}
      <section>
        <div className="flex items-end justify-between">
          <div>
            <h2 className="text-2xl font-bold text-slate-900">
              Yearly Subscription Plans
            </h2>
            <p className="mt-1 text-slate-500">
              Preventive care that keeps you covered all year long.
            </p>
          </div>
          <Link
            href="/subscriptions"
            className="hidden text-sm font-semibold text-brand-600 hover:text-brand-700 sm:inline"
          >
            Compare plans →
          </Link>
        </div>
        <div className="mt-6 grid gap-6 md:grid-cols-2">
          {plans.map((p) => (
            <PlanCard key={p.id} plan={p} />
          ))}
        </div>
      </section>

      {/* Featured doctors */}
      <section>
        <div className="flex items-end justify-between">
          <div>
            <h2 className="text-2xl font-bold text-slate-900">
              Featured Doctors
            </h2>
            <p className="mt-1 text-slate-500">
              Top-rated specialists ready to help.
            </p>
          </div>
          <Link
            href="/doctors"
            className="hidden text-sm font-semibold text-brand-600 hover:text-brand-700 sm:inline"
          >
            View all →
          </Link>
        </div>
        <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {doctors.map((d) => (
            <DoctorCard key={d.id} doctor={d} />
          ))}
        </div>
      </section>
    </div>
  );
}
