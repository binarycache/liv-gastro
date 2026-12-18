import Link from "next/link";
import type { Plan } from "@/lib/types";
import { formatCurrency } from "@/lib/format";

export default function PlanCard({
  plan,
  onSubscribe,
}: {
  plan: Plan;
  onSubscribe?: (plan: Plan) => void;
}) {
  const popular = plan.highlights.includes("Most Popular");
  return (
    <div
      className={`card relative flex flex-col p-6 ${
        popular ? "ring-2 ring-teal-400" : ""
      }`}
    >
      {popular && (
        <span className="absolute -top-3 left-6 badge bg-teal-400 text-brand-600">
          Most Popular
        </span>
      )}
      <h3 className="text-lg font-bold text-brand-600">{plan.name}</h3>
      <p className="mt-1.5 text-sm text-[var(--lg-body)]">{plan.description}</p>
      <div className="mt-4 flex items-baseline gap-1">
        <span className="text-4xl font-bold text-brand-600">
          {formatCurrency(plan.price)}
        </span>
        <span className="text-sm text-[var(--lg-body)]">/year</span>
      </div>
      <ul className="mt-5 flex flex-1 flex-col gap-2.5">
        {plan.features.map((f) => (
          <li
            key={f}
            className="flex items-start gap-2 text-sm text-[var(--lg-body)]"
          >
            <svg
              className="mt-0.5 h-4 w-4 shrink-0 text-teal-500"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2.5}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M5 13l4 4L19 7"
              />
            </svg>
            {f}
          </li>
        ))}
      </ul>
      {onSubscribe ? (
        <button
          onClick={() => onSubscribe(plan)}
          className={popular ? "btn-primary mt-6" : "btn-secondary mt-6"}
        >
          Subscribe Now
        </button>
      ) : (
        <Link
          href="/subscriptions"
          className={
            popular
              ? "btn-primary mt-6 text-center"
              : "btn-secondary mt-6 text-center"
          }
        >
          View plan
        </Link>
      )}
    </div>
  );
}
