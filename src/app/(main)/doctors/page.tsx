import Link from "next/link";
import { store } from "@/lib/store";
import { SPECIALTIES } from "@/lib/types";
import DoctorCard from "@/components/DoctorCard";

export const dynamic = "force-dynamic";

export default async function DoctorsPage({
  searchParams,
}: {
  searchParams: { specialty?: string };
}) {
  const active = searchParams.specialty ?? "all";
  const all = await store.getDoctors();
  const doctors =
    active === "all" ? all : all.filter((d) => d.specialty === active);

  const filters = ["all", ...SPECIALTIES];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-slate-900">Find a Doctor</h1>
        <p className="mt-1 text-slate-500">
          Browse our specialists and book a time that works for you.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {filters.map((f) => {
          const href =
            f === "all" ? "/doctors" : `/doctors?specialty=${encodeURIComponent(f)}`;
          const isActive = active === f;
          return (
            <Link
              key={f}
              href={href}
              className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition ${
                isActive
                  ? "bg-brand-600 text-white"
                  : "border border-slate-300 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              {f === "all" ? "All Specialties" : f}
            </Link>
          );
        })}
      </div>

      {doctors.length === 0 ? (
        <div className="card p-10 text-center">
          <p className="text-slate-500">
            No doctors found in this specialty. Try another filter.
          </p>
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {doctors.map((d) => (
            <DoctorCard key={d.id} doctor={d} />
          ))}
        </div>
      )}
    </div>
  );
}
