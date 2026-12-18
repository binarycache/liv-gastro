/**
 * The facts the privacy policy, the terms and the delete account page state
 * about who runs LivGastro. The pages read only from here, so filling in the
 * real details is a change to this one file.
 *
 * The values are placeholders until the owner gives the real ones. The contact
 * email must match the one in the store listing text (store/).
 */
export const LEGAL = {
  /** The company that publishes the app and runs the website for the clinic. */
  operatorName: "MythyaVerse",
  /** Where patients write about their data and the policy. */
  contactEmail: "privacy@livgastro.in",
  grievanceOfficerName: "Grievance Officer, MythyaVerse",
  grievanceOfficerEmail: "privacy@livgastro.in",
  clinicName: "LivGastro clinic",
  clinicAddress: "Lucknow",
  /** Shown at the top of both pages; change it whenever the text changes. */
  lastUpdated: "18 December 2026",
};

/** The clinic as one line: name and address. */
export function clinicLine(): string {
  return `${LEGAL.clinicName}, ${LEGAL.clinicAddress}`;
}

/**
 * The retention rules in the words the pages use. They must match
 * GRACE_DAYS and RECORD_RETENTION_DAYS in account-deletion.ts.
 */
export const ERASE_AFTER = "30 days";
export const RECORDS_KEPT_FOR = "1 year";
