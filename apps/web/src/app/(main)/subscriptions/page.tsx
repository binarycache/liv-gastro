import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { store } from "@/lib/store";
import SubscribeForm from "@/components/SubscribeForm";
import { formatDate, formatCurrency } from "@/lib/format";

export default async function SubscriptionsPage() {
  const session = await getServerSession(authOptions);
  const plans = await store.getPlans();
  const subs =
    session?.user?.id
      ? await store.getPatientSubscriptions(session.user.id)
      : [];

  return (
    <div className="space-y-10">
      <div className="mx-auto max-w-2xl text-center">
        <h1 className="text-3xl font-bold tracking-tight text-brand-600">
          Health plans
        </h1>
        <p className="mt-2 text-[var(--lg-body)]">
          Yearly subscriptions for preventive checkups and vaccinations. Browse
          freely; sign in only when you are ready to subscribe.
        </p>
      </div>

      <div className="mx-auto max-w-4xl">
        <SubscribeForm plans={plans} />
      </div>

      {subs.length > 0 && (
        <section className="mx-auto max-w-4xl">
          <h2 className="mb-4 text-center text-xl font-bold text-brand-600">
            My subscriptions
          </h2>
          <div className="space-y-3">
            {subs.map((s) => (
              <div
                key={s.id}
                className="card flex flex-wrap items-center justify-between gap-3 p-5"
              >
                <div>
                  <p className="font-semibold text-brand-600">{s.planName}</p>
                  <p className="text-sm text-[var(--lg-body)]">
                    {s.patientName} · {s.patientEmail}
                  </p>
                </div>
                <div className="flex items-center gap-4">
                  <div className="text-right text-sm">
                    {s.status === "active" ? (
                      <p className="text-[var(--lg-body)]">
                        Active until{" "}
                        <span className="font-medium text-brand-600">
                          {formatDate(s.endDate)}
                        </span>
                      </p>
                    ) : s.status === "pending" ? (
                      <p className="text-[var(--lg-body)]">
                        Request received. The clinic will confirm your plan.
                      </p>
                    ) : (
                      <p className="text-[var(--lg-body)]">
                        {s.status === "expired" ? "Ended" : "Ends"}{" "}
                        <span className="font-medium text-brand-600">
                          {formatDate(s.endDate)}
                        </span>
                      </p>
                    )}
                    <p className="text-slate-400">
                      {formatCurrency(s.price)}/year
                    </p>
                  </div>
                  <span
                    className={`badge capitalize ${
                      s.status === "active"
                        ? "bg-teal-100 text-teal-700"
                        : s.status === "pending"
                          ? "bg-amber-100 text-amber-700"
                          : "bg-slate-100 text-slate-600"
                    }`}
                  >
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
