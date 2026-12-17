import Image from "next/image";
import Link from "next/link";
import { store } from "@/lib/store";
import PlanCard from "@/components/PlanCard";
import HomeDoctorCard from "@/components/HomeDoctorCard";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [plans, doctors] = await Promise.all([
    store.getPlans(),
    store.getDoctors(),
  ]);

  const ordered = [...doctors].sort((a, b) => {
    const rank = (slug?: string | null) =>
      slug === "dr-shivam-bajpai"
        ? 0
        : slug === "dr-akanksha-gupta-bajpai"
          ? 1
          : 2;
    return rank(a.slug) - rank(b.slug);
  });

  return (
    <div>
      <section className="relative left-1/2 right-1/2 -ml-[50vw] -mr-[50vw] w-screen -mt-8 overflow-hidden">
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(ellipse 70% 50% at 50% 0%, rgba(57,202,187,0.18), transparent 55%), linear-gradient(165deg, #002c5d 0%, #003a73 55%, #00244d 100%)",
          }}
        />
        <div className="relative z-10 mx-auto max-w-5xl px-4 pb-12 pt-14 sm:pb-14 sm:pt-16">
          <div className="mx-auto flex max-w-2xl flex-col items-center text-center">
            <div className="flex items-center gap-3">
              <Image
                src="/brand/livgastro-logo.png"
                alt=""
                width={44}
                height={44}
                className="h-11 w-11 rounded-full object-cover ring-2 ring-white/30"
                priority
              />
              <p className="text-2xl font-bold tracking-tight text-white sm:text-[1.75rem]">
                LivGastro
              </p>
            </div>

            <h1 className="mt-5 text-3xl font-bold leading-tight tracking-tight text-white sm:text-4xl">
              Book an appointment with our doctors
            </h1>
            <p className="mt-3 text-base leading-relaxed text-white/85 sm:text-[1.05rem]">
              Liver, gastro, diabetes, and physician care in Lucknow. Choose a
              specialist and reserve an open slot.
            </p>
          </div>

          <div className="mx-auto mt-9 grid max-w-4xl gap-5 sm:gap-6 md:grid-cols-2">
            {ordered.slice(0, 2).map((d) => (
              <HomeDoctorCard key={d.id} doctor={d} />
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-0 py-12 sm:py-14">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="text-2xl font-bold tracking-tight text-brand-600 sm:text-3xl">
            Yearly health subscriptions
          </h2>
          <p className="mt-2 text-[var(--lg-body)]">
            Preventive checkups and vaccination coverage for the year ahead.
          </p>
        </div>
        <div className="mx-auto mt-8 grid max-w-4xl gap-5 md:grid-cols-2">
          {plans.map((p) => (
            <PlanCard key={p.id} plan={p} />
          ))}
        </div>
        <div className="mt-6 text-center">
          <Link
            href="/subscriptions"
            className="text-sm font-semibold text-teal-600 hover:text-teal-700"
          >
            Compare plans →
          </Link>
        </div>
      </section>
    </div>
  );
}
