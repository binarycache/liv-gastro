import Link from "next/link";
import type { Doctor } from "@/lib/types";
import { formatCurrency, initials } from "@/lib/format";

export default function DoctorCard({ doctor }: { doctor: Doctor }) {
  return (
    <Link
      href={`/doctors/${doctor.id}`}
      className="card group flex flex-col p-5 transition hover:shadow-md"
    >
      <div className="flex items-center gap-4">
        <div
          className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full text-lg font-bold text-white"
          style={{ backgroundColor: doctor.imageColor }}
        >
          {initials(doctor.name)}
        </div>
        <div className="min-w-0">
          <h3 className="truncate text-base font-semibold text-slate-900">
            {doctor.name}
          </h3>
          <p className="text-sm font-medium text-brand-600">
            {doctor.specialty}
          </p>
        </div>
      </div>
      <p className="mt-3 line-clamp-2 text-sm text-slate-500">{doctor.bio}</p>
      <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
        <span className="text-sm text-slate-500">
          {doctor.experienceYears} yrs exp
        </span>
        <span className="text-sm font-semibold text-slate-900">
          {formatCurrency(doctor.fee)}
          <span className="font-normal text-slate-400"> / visit</span>
        </span>
      </div>
      <span className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-brand-600 transition group-hover:gap-2">
        View profile & book →
      </span>
    </Link>
  );
}
