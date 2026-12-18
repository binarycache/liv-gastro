import type { Metadata } from "next";
import Link from "next/link";
import {
  LegalDocument,
  LegalList,
  LegalSection,
} from "@/components/LegalDocument";
import { ERASE_AFTER, LEGAL, RECORDS_KEPT_FOR, clinicLine } from "@/lib/legal";

export const metadata: Metadata = {
  title: "Privacy policy | LivGastro",
  description:
    "What the LivGastro app and website collect, why, how long we keep it, and how to delete your account.",
};

export default function PrivacyPage() {
  const mail = (address: string) => (
    <a
      href={`mailto:${address}`}
      className="font-semibold text-teal-700 underline hover:text-teal-800"
    >
      {address}
    </a>
  );

  return (
    <LegalDocument
      title="Privacy policy"
      updated={LEGAL.lastUpdated}
      intro="This page explains what the LivGastro app and website collect about you, why we collect it, how long we keep it, and what you can do about it."
    >
      <LegalSection title="Who runs LivGastro">
        <p>
          The LivGastro app and website are run by {LEGAL.operatorName} for the{" "}
          {clinicLine()} and its doctors. On this page, &quot;we&quot; means{" "}
          {LEGAL.operatorName} and the clinic. You can write to us at{" "}
          {mail(LEGAL.contactEmail)}.
        </p>
      </LegalSection>

      <LegalSection title="What we collect">
        <p>We collect only what we need to book your visits and look after you:</p>
        <LegalList>
          <li>Your name, email address and phone number. The phone number is optional.</li>
          <li>
            Your password. We keep it only as a hash, a scrambled form that
            cannot be turned back into the password.
          </li>
          <li>
            If you sign in with Google, the name and photo Google shares with
            us, and your email address.
          </li>
          <li>
            The visits you book: the doctor, the date and time, whether it is at
            the clinic or by video, and the reason you write.
          </li>
          <li>Your health plan requests, and whether they are paid.</li>
        </LegalList>
        <p>
          We never see your card details. When online payments are switched on,
          they are handled by Razorpay.
        </p>
        <p>
          A video visit is a live call between you and your doctor. We do not
          record it and we do not store it.
        </p>
      </LegalSection>

      <LegalSection title="Why we use it">
        <LegalList>
          <li>To book, move and cancel your visits.</li>
          <li>To send you reminders about your visits.</li>
          <li>So your doctor can look after you.</li>
          <li>To keep the clinic&apos;s records of your visits and plans.</li>
        </LegalList>
        <p>We do not use your data for anything else.</p>
      </LegalSection>

      <LegalSection title="Who else handles your data">
        <p>
          We use these companies to run the service. They handle your data only
          to do that job for us.
        </p>
        <LegalList>
          <li>Vercel hosts the website and the app&apos;s server.</li>
          <li>Neon holds the database with your account and your visits.</li>
          <li>LiveKit carries the live video of a video visit.</li>
          <li>Razorpay takes online payments, once they are switched on.</li>
        </LegalList>
        <p>
          We do not show ads. We do not sell your data. We do not track you
          across other apps or websites.
        </p>
      </LegalSection>

      <LegalSection title="How long we keep it">
        <LegalList>
          <li>Your account stays until you delete it.</li>
          <li>
            After you ask to delete your account, it is erased {ERASE_AFTER}{" "}
            later. If you sign in again before then, nothing is erased.
          </li>
          <li>
            The records of your visits and health plan requests stay with the
            clinic for {RECORDS_KEPT_FOR} after the visit, or after the end of
            the plan. They hold your name, email address, phone number and the
            reason you gave, and they are no longer tied to a login. The clinic
            keeps them as medical records. After that they are deleted.
          </li>
        </LegalList>
      </LegalSection>

      <LegalSection title="Your rights">
        <p>
          Under India&apos;s Digital Personal Data Protection Act, 2023, you can
          ask to see the data we hold about you, ask us to correct it, ask us to
          delete it, and complain if you think we have handled it wrongly.
        </p>
        <p>
          To do any of these, write to {mail(LEGAL.contactEmail)}. If you are
          not happy with the answer, write to our grievance officer:{" "}
          {LEGAL.grievanceOfficerName},{" "}
          {mail(LEGAL.grievanceOfficerEmail)}.
        </p>
      </LegalSection>

      <LegalSection title="Children">
        <p>
          If you are under 18, a parent or guardian must set up the account and
          book your visits with you.
        </p>
      </LegalSection>

      <LegalSection title="How to delete your account">
        <p>
          In the app, open Profile, then Delete account. On the website, go to
          the{" "}
          <Link
            href="/delete-account"
            className="font-semibold text-teal-700 underline hover:text-teal-800"
          >
            delete account page
          </Link>
          . Either way you are signed out everywhere, your upcoming visits are
          cancelled, and your account is erased {ERASE_AFTER} later unless you
          sign in again before then.
        </p>
      </LegalSection>

      <LegalSection title="Contact">
        <p>
          Questions about this page: {mail(LEGAL.contactEmail)}.
          <br />
          Grievance officer: {LEGAL.grievanceOfficerName},{" "}
          {mail(LEGAL.grievanceOfficerEmail)}.
          <br />
          Clinic: {clinicLine()}.
        </p>
      </LegalSection>
    </LegalDocument>
  );
}
