import Link from "next/link";
import { store } from "@/lib/store";
import DoctorCard from "@/components/DoctorCard";

export const dynamic = "force-dynamic";

export default async function DoctorsPage({
  searchParams,
}: {
  searchParams: { specialty?: string };
}) {
  const active = searchParams.specialty ?? "all";
  const all = await store.getDoctors();
  const specialties = Array.from(new Set(all.map((d) => d.specialty))).sort();
  const doctors =
    active === "all" ? all : all.filter((d) => d.specialty === active);

  const filters = ["all", ...specialties];

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <div className="mx-auto max-w-2xl text-center">
        <h1 className="text-3xl font-bold tracking-tight text-brand-600">
          Find a doctor
        </h1>
        <p className="mt-2 text-[var(--lg-body)]">
          Browse our team and book an open slot that works for you.
        </p>
      </div>

      <div className="flex flex-wrap justify-center gap-2">
        {filters.map((f) => {
          const href =
            f === "all"
              ? "/doctors"
              : `/doctors?specialty=${encodeURIComponent(f)}`;
          const isActive = active === f;
          return (
            <Link
              key={f}
              href={href}
              className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition ${
                isActive
                  ? "bg-brand-600 text-white"
                  : "border border-slate-200 bg-white text-[var(--lg-body)] hover:bg-slate-50"
              }`}
            >
              {f === "all" ? "All specialties" : f}
            </Link>
          );
        })}
      </div>

      {doctors.length === 0 ? (
        <div className="card p-10 text-center">
          <p className="text-[var(--lg-body)]">
            No doctors found in this specialty. Try another filter.
          </p>
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2">
          {doctors.map((d) => (
            <DoctorCard key={d.id} doctor={d} />
          ))}
        </div>
      )}
    </div>
  );
}
