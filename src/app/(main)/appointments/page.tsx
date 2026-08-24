import Link from "next/link";
import { store } from "@/lib/store";
import { formatDate, initials } from "@/lib/format";

const statusStyles: Record<string, string> = {
  pending: "bg-amber-100 text-amber-700",
  confirmed: "bg-teal-100 text-teal-700",
  cancelled: "bg-red-100 text-red-700",
};

export default function AppointmentsPage() {
  const appts = store.getAppointments();

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="text-3xl font-bold text-slate-900">
            My Appointments
          </h1>
          <p className="mt-1 text-slate-500">
            Review your upcoming and past appointments.
          </p>
        </div>
        <Link href="/doctors" className="btn-primary">
          Book New
        </Link>
      </div>

      {appts.length === 0 ? (
        <div className="card p-12 text-center">
          <p className="text-slate-500">You have no appointments yet.</p>
          <Link href="/doctors" className="btn-primary mt-4">
            Find a Doctor
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {appts.map((a) => {
            const doctor = store.getDoctor(a.doctorId);
            const slot = store.getSlot(a.slotId);
            return (
              <div key={a.id} className="card flex flex-wrap items-center gap-4 p-5">
                {doctor && (
                  <div
                    className="flex h-12 w-12 items-center justify-center rounded-full text-sm font-bold text-white"
                    style={{ backgroundColor: doctor.imageColor }}
                  >
                    {initials(doctor.name)}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-slate-900">
                    {doctor?.name ?? "Doctor"}
                  </p>
                  <p className="text-sm text-slate-500">
                    {doctor?.specialty}
                    {slot && ` · ${formatDate(slot.date)} at ${slot.time}`}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-400">
                    {a.reason || "No reason provided"}
                  </p>
                </div>
                <span
                  className={`badge capitalize ${statusStyles[a.status] ?? "bg-slate-100 text-slate-600"}`}
                >
                  {a.status}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
