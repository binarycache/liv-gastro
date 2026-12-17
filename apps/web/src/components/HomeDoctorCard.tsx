import Image from "next/image";
import Link from "next/link";
import type { Doctor } from "@/lib/types";
import { formatCurrency, initials } from "@/lib/format";
import { doctorPortrait } from "@/lib/doctor-images";

export default function HomeDoctorCard({ doctor }: { doctor: Doctor }) {
  const portrait = doctorPortrait(doctor.slug);

  return (
    <article className="card flex flex-col overflow-hidden transition hover:border-teal-200/80 hover:shadow-md">
      <div className="relative aspect-[5/4] w-full bg-[var(--lg-surface-muted)]">
        {portrait ? (
          <Image
            src={portrait.src}
            alt={portrait.alt}
            fill
            priority
            sizes="(max-width: 768px) 100vw, 360px"
            className="object-cover object-top"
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

      <div className="flex flex-1 flex-col p-5">
        <h3 className="text-base font-bold text-brand-600 sm:text-lg">
          {doctor.name}
        </h3>
        <p className="mt-0.5 text-sm font-medium text-teal-700">
          {doctor.specialty}
        </p>
        <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-[var(--lg-body)]">
          {doctor.bio}
        </p>

        <div className="mt-4 flex items-baseline gap-1">
          <span className="text-2xl font-bold tracking-tight text-brand-600 sm:text-3xl">
            {formatCurrency(doctor.fee)}
          </span>
          <span className="text-sm text-[var(--lg-body)]">/visit</span>
        </div>

        <ul className="mt-4 space-y-2">
          <li className="flex items-start gap-2 text-sm text-[var(--lg-body)]">
            <CheckIcon />
            {doctor.experienceYears} years experience
          </li>
          <li className="flex items-start gap-2 text-sm text-[var(--lg-body)]">
            <CheckIcon />
            {doctor.qualifications}
          </li>
        </ul>

        <Link
          href={`/doctors/${doctor.id}`}
          className="btn-primary mt-5 inline-flex items-center justify-center gap-2.5 !py-2.5 text-center"
        >
          {portrait ? (
            <span className="relative h-7 w-7 overflow-hidden rounded-full ring-2 ring-white/50">
              <Image
                src={portrait.src}
                alt=""
                fill
                sizes="28px"
                className="object-cover object-top"
              />
            </span>
          ) : null}
          Book appointment
          <span aria-hidden>→</span>
        </Link>
      </div>
    </article>
  );
}

function CheckIcon() {
  return (
    <svg
      className="mt-0.5 h-4 w-4 shrink-0 text-teal-500"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth={2.5}
      aria-hidden
    >
      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
    </svg>
  );
}
