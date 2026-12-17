import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { store } from "@/lib/store";
import { formatCurrency, initials } from "@/lib/format";
import { doctorPortrait } from "@/lib/doctor-images";
import BookingForm from "@/components/BookingForm";

export const dynamic = "force-dynamic";

export default async function DoctorDetailPage({
  params,
}: {
  params: { id: string };
}) {
  const doctor = await store.getDoctor(params.id);
  if (!doctor) notFound();

  const slots = await store.getSlots(doctor.id);
  const portrait = doctorPortrait(doctor.slug);

  return (
    <div className="space-y-8">
      <Link
        href="/doctors"
        className="inline-flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-slate-700"
      >
        ← Back to all doctors
      </Link>

      <div className="card overflow-hidden p-6">
        <div className="flex flex-wrap items-start gap-5">
          <div className="relative h-28 w-28 shrink-0 overflow-hidden rounded-2xl bg-slate-100 ring-1 ring-slate-200 sm:h-32 sm:w-32">
            {portrait ? (
              <Image
                src={portrait.src}
                alt={portrait.alt}
                fill
                priority
                sizes="128px"
                className="object-cover object-top"
              />
            ) : (
              <div
                className="flex h-full w-full items-center justify-center text-2xl font-bold text-white"
                style={{ backgroundColor: doctor.imageColor }}
              >
                {initials(doctor.name)}
              </div>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl font-bold text-brand-600">{doctor.name}</h1>
            <p className="font-medium text-teal-700">{doctor.specialty}</p>
            <p className="mt-3 text-[var(--lg-body)]">{doctor.bio}</p>
          </div>
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl bg-[var(--lg-surface-muted)] p-4">
            <p className="text-xs font-medium uppercase text-slate-400">
              Experience
            </p>
            <p className="mt-1 text-lg font-semibold text-brand-600">
              {doctor.experienceYears} years
            </p>
          </div>
          <div className="rounded-xl bg-[var(--lg-surface-muted)] p-4">
            <p className="text-xs font-medium uppercase text-slate-400">
              Qualifications
            </p>
            <p className="mt-1 text-sm font-semibold text-brand-600">
              {doctor.qualifications}
            </p>
          </div>
          <div className="rounded-xl bg-[var(--lg-surface-muted)] p-4">
            <p className="text-xs font-medium uppercase text-slate-400">
              Consultation Fee
            </p>
            <p className="mt-1 text-lg font-semibold text-brand-600">
              {formatCurrency(doctor.fee)}
            </p>
          </div>
        </div>
      </div>

      <div>
        <h2 className="mb-4 text-xl font-bold text-brand-600">
          Book an Appointment
        </h2>
        <BookingForm doctorId={doctor.id} slots={slots} />
      </div>
    </div>
  );
}
