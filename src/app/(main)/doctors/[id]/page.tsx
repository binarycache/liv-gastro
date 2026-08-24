import Link from "next/link";
import { notFound } from "next/navigation";
import { store } from "@/lib/store";
import { formatCurrency, initials } from "@/lib/format";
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

  return (
    <div className="space-y-8">
      <Link
        href="/doctors"
        className="inline-flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-slate-700"
      >
        ← Back to all doctors
      </Link>

      <div className="card overflow-hidden">
        <div
          className="h-24"
          style={{ backgroundColor: doctor.imageColor }}
        />
        <div className="px-6 pb-6">
          <div className="-mt-10 flex items-end gap-4">
            <div
              className="flex h-20 w-20 items-center justify-center rounded-2xl border-4 border-white text-xl font-bold text-white shadow-sm"
              style={{ backgroundColor: doctor.imageColor }}
            >
              {initials(doctor.name)}
            </div>
          </div>
          <div className="mt-3">
            <h1 className="text-2xl font-bold text-slate-900">{doctor.name}</h1>
            <p className="font-medium text-brand-600">{doctor.specialty}</p>
          </div>
          <p className="mt-4 text-slate-600">{doctor.bio}</p>

          <div className="mt-6 grid gap-4 sm:grid-cols-3">
            <div className="rounded-xl bg-slate-50 p-4">
              <p className="text-xs font-medium uppercase text-slate-400">
                Experience
              </p>
              <p className="mt-1 text-lg font-semibold text-slate-900">
                {doctor.experienceYears} years
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 p-4">
              <p className="text-xs font-medium uppercase text-slate-400">
                Qualifications
              </p>
              <p className="mt-1 text-sm font-semibold text-slate-900">
                {doctor.qualifications}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 p-4">
              <p className="text-xs font-medium uppercase text-slate-400">
                Consultation Fee
              </p>
              <p className="mt-1 text-lg font-semibold text-slate-900">
                {formatCurrency(doctor.fee)}
              </p>
            </div>
          </div>
        </div>
      </div>

      <div>
        <h2 className="mb-4 text-xl font-bold text-slate-900">
          Book an Appointment
        </h2>
        <BookingForm doctorId={doctor.id} slots={slots} />
      </div>
    </div>
  );
}
