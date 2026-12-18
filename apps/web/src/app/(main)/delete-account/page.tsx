import type { Metadata } from "next";
import Link from "next/link";
import DeleteAccountForm from "@/components/DeleteAccountForm";
import { getRequestUser } from "@/lib/mobile-auth";
import { store } from "@/lib/store";
import { ERASE_AFTER, LEGAL, RECORDS_KEPT_FOR } from "@/lib/legal";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Delete your account | LivGastro",
  description:
    "How to delete your LivGastro account, and what happens to your data when you do.",
};

export default async function DeleteAccountPage() {
  const user = await getRequestUser();
  const isPatient = user?.role === "PATIENT";
  // An account with a password asks for it again; a Google-only account has none.
  const row = isPatient && user ? await store.getUserById(user.id) : null;
  const hasPassword = Boolean(row?.passwordHash);

  return (
    <article className="mx-auto max-w-prose space-y-8">
      <header>
        <p className="text-sm font-medium text-teal-700">LivGastro</p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight text-brand-600">
          Delete your account
        </h1>
        <p className="mt-3 leading-relaxed text-[var(--lg-body)]">
          You can delete your LivGastro account here or in the app. Please read
          what happens first.
        </p>
      </header>

      <section className="space-y-3">
        <h2 className="text-xl font-bold text-brand-600">What happens</h2>
        <ol className="list-decimal space-y-2 pl-5 leading-relaxed text-[var(--lg-body)]">
          <li>You are signed out on every device.</li>
          <li>
            Your upcoming visits and unpaid health plan requests are cancelled.
            The times you held are open to other patients again.
          </li>
          <li>
            Your account is erased {ERASE_AFTER} later. If you sign in again
            before then, nothing is erased and your account stays.
          </li>
          <li>
            The clinic keeps the records of your visits and health plans for{" "}
            {RECORDS_KEPT_FOR} after the visit or the end of the plan, as
            medical records. They hold your name, email address, phone number
            and the reason you gave, and they are no longer tied to a login.
            After that they are deleted. Read the{" "}
            <Link
              href="/privacy"
              className="font-semibold text-teal-700 underline hover:text-teal-800"
            >
              privacy policy
            </Link>{" "}
            for the details.
          </li>
        </ol>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-bold text-brand-600">In the app</h2>
        <p className="leading-relaxed text-[var(--lg-body)]">
          Open the LivGastro app and sign in. Tap Profile, then Delete account,
          enter your password and tap Delete my account.
        </p>
      </section>

      <section className="card space-y-4 p-6">
        <h2 className="text-xl font-bold text-brand-600">On this website</h2>
        {!user ? (
          <>
            <p className="leading-relaxed text-[var(--lg-body)]">
              Sign in with the account you want to delete.
            </p>
            <Link
              href="/login?callbackUrl=/delete-account"
              className="btn-primary"
            >
              Sign in to delete your account
            </Link>
          </>
        ) : !isPatient ? (
          <p className="leading-relaxed text-[var(--lg-body)]">
            The clinic closes staff accounts. Please ask the clinic to close
            this one: write to{" "}
            <a
              href={`mailto:${LEGAL.contactEmail}`}
              className="font-semibold text-teal-700 underline hover:text-teal-800"
            >
              {LEGAL.contactEmail}
            </a>
            .
          </p>
        ) : (
          <>
            <p className="leading-relaxed text-[var(--lg-body)]">
              You are signed in as {user.email}.
            </p>
            <DeleteAccountForm hasPassword={hasPassword} />
          </>
        )}
      </section>
    </article>
  );
}
