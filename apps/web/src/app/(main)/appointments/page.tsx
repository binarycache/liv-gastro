import Link from "next/link";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { store } from "@/lib/store";
import { formatDate, initials } from "@/lib/format";

const statusStyles: Record<string, string> = {
  pending: "bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-200",
  confirmed: "bg-teal-50 text-teal-800 ring-1 ring-inset ring-teal-200",
  cancelled: "bg-red-50 text-red-700 ring-1 ring-inset ring-red-200",
  completed: "bg-sky-50 text-sky-800 ring-1 ring-inset ring-sky-200",
  "no-show": "bg-slate-100 text-slate-700 ring-1 ring-inset ring-slate-200",
};

export default async function AppointmentsPage() {
  const session = await getServerSession(authOptions);
  if (!session || !session.user?.id) {
    redirect("/login?callbackUrl=/appointments");
  }

  const appts = await store.getPatientAppointments(session.user.id);
  const rows = await Promise.all(
    appts.map(async (a) => ({
      appt: a,
      doctor: await store.getDoctor(a.doctorId),
      slot: await store.getSlot(a.slotId),
    }))
  );

  const firstName = session.user.name?.split(/\s+/)[0] ?? "there";

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-teal-600">Your care</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-brand-600">
            Appointments
          </h1>
          <p className="mt-1.5 max-w-lg text-[var(--lg-body)]">
            {rows.length === 0
              ? `Welcome, ${firstName}. Book a visit when you are ready.`
              : "Upcoming and past visits with LivGastro specialists."}
          </p>
        </div>
        {rows.length > 0 && (
          <Link href="/doctors" className="btn-primary shrink-0 self-start sm:self-auto">
            Book another
          </Link>
        )}
      </div>

      {rows.length === 0 ? (
        <div className="relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
          <div
            className="pointer-events-none absolute inset-0 opacity-90"
            style={{
              background:
                "radial-gradient(ellipse 80% 60% at 100% 0%, rgba(57,202,187,0.12), transparent 55%), radial-gradient(ellipse 60% 50% at 0% 100%, rgba(0,44,93,0.06), transparent 50%)",
            }}
          />
          <div className="relative mx-auto flex max-w-md flex-col items-center px-6 py-14 text-center">
            <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-50 text-teal-600 ring-1 ring-teal-100">
              <CalendarIcon />
            </div>
            <h2 className="text-xl font-bold text-brand-600">
              No appointments yet
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[var(--lg-body)]">
              Choose a doctor, pick an open slot, and confirm. Payment with
              Razorpay comes next when you are ready to pay.
            </p>
            <ol className="mt-6 w-full space-y-2 text-left text-sm text-[var(--lg-body)]">
              {[
                "Browse specialists and fees",
                "Pick a date and open time",
                "Confirm your visit",
              ].map((step, i) => (
                <li
                  key={step}
                  className="flex items-center gap-3 rounded-xl bg-[var(--lg-surface-muted)]/80 px-3.5 py-2.5"
                >
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-600 text-xs font-bold text-white">
                    {i + 1}
                  </span>
                  {step}
                </li>
              ))}
            </ol>
            <div className="mt-8 flex w-full flex-col gap-2.5 sm:flex-row sm:justify-center">
              <Link href="/doctors" className="btn-primary">
                Find a doctor
              </Link>
              <Link href="/subscriptions" className="btn-secondary">
                View health plans
              </Link>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {rows.map(({ appt: a, doctor, slot }) => (
            <div
              key={a.id}
              className="card flex flex-wrap items-center gap-4 p-5 transition hover:border-teal-200/80"
            >
              {doctor && (
                <div
                  className="flex h-12 w-12 items-center justify-center rounded-full text-sm font-bold text-white"
                  style={{ backgroundColor: doctor.imageColor }}
                >
                  {initials(doctor.name)}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-brand-600">
                  {doctor?.name ?? "Doctor"}
                </p>
                <p className="text-sm text-[var(--lg-body)]">
                  {doctor?.specialty}
                  {slot && ` · ${formatDate(slot.date)} at ${slot.time}`}
                </p>
                {a.mode === "video" ? (
                  <p className="mt-0.5 text-xs font-medium text-teal-700">
                    Online consultation (join from the app)
                  </p>
                ) : null}
                {a.reason ? (
                  <p className="mt-0.5 text-xs text-slate-400">{a.reason}</p>
                ) : null}
              </div>
              <span
                className={`badge capitalize ${
                  statusStyles[a.status] ?? "bg-slate-100 text-slate-600"
                }`}
              >
                {a.status}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function CalendarIcon() {
  return (
    <svg
      width="28"
      height="28"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M3 9h18" />
      <path d="M8 3v4M16 3v4" />
      <path d="M8 13h.01M12 13h.01M16 13h.01M8 17h.01M12 17h.01" />
    </svg>
  );
}
