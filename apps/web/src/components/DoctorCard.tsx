import Image from "next/image";
import Link from "next/link";
import type { Doctor } from "@/lib/types";
import { formatCurrency, initials } from "@/lib/format";
import { doctorPortrait } from "@/lib/doctor-images";

export default function DoctorCard({ doctor }: { doctor: Doctor }) {
  const portrait = doctorPortrait(doctor.slug);

  return (
    <Link
      href={`/doctors/${doctor.id}`}
      className="card group flex flex-col overflow-hidden transition hover:border-teal-200 hover:shadow-md"
    >
      <div className="relative aspect-[5/4] w-full bg-[var(--lg-surface-muted)]">
        {portrait ? (
          <Image
            src={portrait.src}
            alt={portrait.alt}
            fill
            sizes="(max-width: 640px) 100vw, 50vw"
            className="object-cover object-top transition duration-300 group-hover:scale-[1.02]"
          />
        ) : (
          <div
            className="flex h-full w-full items-center justify-center text-3xl font-bold text-white"
            style={{ backgroundColor: doctor.imageColor }}
          >
            {initials(doctor.name)}
          </div>
        )}
      </div>
      <div className="flex flex-1 flex-col items-center p-5 text-center">
        <h3 className="text-base font-semibold text-brand-600">
          {doctor.name}
        </h3>
        <p className="mt-0.5 text-sm font-medium text-teal-700">
          {doctor.specialty}
        </p>
        <p className="mt-3 line-clamp-2 text-sm text-[var(--lg-body)]">
          {doctor.bio}
        </p>
        <div className="mt-4 flex w-full items-center justify-center gap-3 border-t border-slate-100 pt-3 text-sm">
          <span className="text-[var(--lg-body)]">
            {doctor.experienceYears} yrs exp
          </span>
          <span className="text-slate-300" aria-hidden>
            ·
          </span>
          <span className="font-semibold text-brand-600">
            {formatCurrency(doctor.fee)}
            <span className="font-normal text-slate-400"> / visit</span>
          </span>
        </div>
        <span className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-teal-600 transition group-hover:gap-2">
          View profile & book →
        </span>
      </div>
    </Link>
  );
}
