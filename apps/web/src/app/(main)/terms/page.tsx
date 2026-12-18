import type { Metadata } from "next";
import Link from "next/link";
import {
  LegalDocument,
  LegalList,
  LegalSection,
} from "@/components/LegalDocument";
import { LEGAL, clinicLine } from "@/lib/legal";

export const metadata: Metadata = {
  title: "Terms | LivGastro",
  description:
    "The terms for using the LivGastro app and website: booking, video visits, fees and your account.",
};

export default function TermsPage() {
  return (
    <LegalDocument
      title="Terms"
      updated={LEGAL.lastUpdated}
      intro="These are the terms for using the LivGastro app and website. By signing up or booking a visit, you agree to them."
    >
      <LegalSection title="About LivGastro">
        <p>
          LivGastro connects you with the registered doctors of the{" "}
          {clinicLine()}. You can book a visit at the clinic or a video visit.
          The app and website are run by {LEGAL.operatorName} for the clinic.
        </p>
      </LegalSection>

      <LegalSection title="Not for emergencies">
        <p>
          LivGastro is not for emergencies. If you or someone else is in danger
          or very unwell, call 112 or go to the nearest hospital. Do not wait
          for a booked visit.
        </p>
      </LegalSection>

      <LegalSection title="Medical advice">
        <p>
          The advice you get in a visit is your doctor&apos;s own advice about
          you. The app and the website do not give medical advice. Always talk
          to your doctor before making medical decisions.
        </p>
      </LegalSection>

      <LegalSection title="Booking, cancelling and moving a visit">
        <LegalList>
          <li>
            You choose a doctor, a day and an open time. An open time can be
            booked by one patient only. If someone books it first, you are asked
            to pick another.
          </li>
          <li>
            The clinic may need to confirm your visit. Until it does, the visit
            shows as a request.
          </li>
          <li>
            You can cancel a visit, or move it to another open time of the same
            doctor, until the visit starts. After that you cannot.
          </li>
          <li>When you cancel or move a visit, the time you held is open to others.</li>
        </LegalList>
      </LegalSection>

      <LegalSection title="Video visits">
        <LegalList>
          <li>
            You need a phone with a camera and a microphone, a good internet
            connection and a quiet place where you can talk freely.
          </li>
          <li>You agree to the online consultation when you book it.</li>
          <li>
            You can join from 15 minutes before the visit starts. The room
            closes 1 hour after the start time.
          </li>
          <li>
            The call is not recorded. Your doctor may ask you to come to the
            clinic if that is needed.
          </li>
        </LegalList>
      </LegalSection>

      <LegalSection title="Fees and payments">
        <p>
          The fee is shown with each doctor and each health plan. When online
          payments are switched on, you pay through Razorpay and we never see
          your card details. Until then, the clinic tells you how to pay.
        </p>
      </LegalSection>

      <LegalSection title="Your account">
        <p>
          Keep your password to yourself, and give correct details when you
          book. You are responsible for what is done with your account. If you
          think someone else is using it, write to us at once. You can delete
          your account at any time: see the{" "}
          <Link
            href="/delete-account"
            className="font-semibold text-teal-700 underline hover:text-teal-800"
          >
            delete account page
          </Link>{" "}
          and the{" "}
          <Link
            href="/privacy"
            className="font-semibold text-teal-700 underline hover:text-teal-800"
          >
            privacy policy
          </Link>
          .
        </p>
      </LegalSection>

      <LegalSection title="Fair use">
        <p>
          We may suspend or close an account that is misused. For example, by
          making bookings that are not meant to be kept, by being abusive to
          the clinic&apos;s staff or doctors, or by trying to break into the
          service.
        </p>
      </LegalSection>

      <LegalSection title="Who runs the service">
        <p>
          {LEGAL.operatorName} runs the app and the website for the{" "}
          {clinicLine()}. The medical care is given by the clinic&apos;s doctors.
        </p>
      </LegalSection>

      <LegalSection title="Law">
        <p>
          These terms follow the laws of India. The courts of Lucknow can hear
          any dispute about them.
        </p>
      </LegalSection>

      <LegalSection title="Contact">
        <p>
          Write to us at{" "}
          <a
            href={`mailto:${LEGAL.contactEmail}`}
            className="font-semibold text-teal-700 underline hover:text-teal-800"
          >
            {LEGAL.contactEmail}
          </a>
          .
        </p>
      </LegalSection>
    </LegalDocument>
  );
}
