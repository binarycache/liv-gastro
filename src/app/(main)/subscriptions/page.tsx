import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { store } from "@/lib/store";
import SubscribeForm from "@/components/SubscribeForm";
import { formatDate } from "@/lib/format";

export default async function SubscriptionsPage() {
  const session = await getServerSession(authOptions);
  if (!session || !session.user?.id) {
    redirect("/login?callbackUrl=/subscriptions");
  }

  const plans = await store.getPlans();
  const subs = await store.getPatientSubscriptions(session.user.id);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold text-slate-900">Health Plans</h1>
        <p className="mt-1 text-slate-500">
          Yearly subscriptions for preventive health checkups and vaccinations.
        </p>
      </div>

      <SubscribeForm plans={plans} />

      {subs.length > 0 && (
        <section>
          <h2 className="mb-4 text-xl font-bold text-slate-900">
            My Subscriptions
          </h2>
          <div className="space-y-3">
            {subs.map((s) => (
              <div
                key={s.id}
                className="card flex flex-wrap items-center justify-between gap-3 p-5"
              >
                <div>
                  <p className="font-semibold text-slate-900">{s.planName}</p>
                  <p className="text-sm text-slate-500">
                    {s.patientName} · {s.patientEmail}
                  </p>
                </div>
                <div className="flex items-center gap-4">
                  <div className="text-right text-sm">
                    <p className="text-slate-500">
                      Active until{" "}
                      <span className="font-medium text-slate-700">
                        {formatDate(s.endDate)}
                      </span>
                    </p>
                    <p className="text-slate-400">${s.price}/year</p>
                  </div>
                  <span className="badge capitalize bg-teal-100 text-teal-700">
                    {s.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
