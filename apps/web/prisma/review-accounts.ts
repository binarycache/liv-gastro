/**
 * The patient login that the store reviewers (Apple App Review and Google
 * Play) use to sign in to the app.
 *
 * Run with "npm run db:review" (tsx prisma/review-accounts.ts). Email and
 * password come from the shell environment of that one command, never from
 * this file or from a file on disk:
 *   REVIEW_PATIENT_EMAIL, REVIEW_PATIENT_PASSWORD
 * Use an email that belongs to nobody else, and a password of at least 8
 * characters.
 *
 * The script only upserts one patient. It never deletes. If the email already
 * belongs to a doctor or an admin, that row is left exactly as it is and the
 * script stops with a message. Running it again for the same email sets the
 * password again, signs out every device, and clears a pending account
 * deletion, so the login works again after a reviewer tried "Delete account".
 * The password is hashed with bcrypt and is never printed or logged.
 */
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

const EMAIL_VARIABLE = "REVIEW_PATIENT_EMAIL";
const PASSWORD_VARIABLE = "REVIEW_PATIENT_PASSWORD";
/** The name shown on the reviewer's visits. */
const REVIEWER_NAME = "App Reviewer";
/** The shortest password the app accepts when a patient changes it. */
const MIN_PASSWORD_LENGTH = 8;

/** A reason the script stops, written for the person who runs it. */
class Refused extends Error {}

async function main() {
  const email = (process.env[EMAIL_VARIABLE] ?? "").trim().toLowerCase();
  const password = process.env[PASSWORD_VARIABLE] ?? "";

  if (!email || !password) {
    throw new Refused(
      EMAIL_VARIABLE + " and " + PASSWORD_VARIABLE + " must both be set"
    );
  }
  if (!email.includes("@")) {
    throw new Refused(EMAIL_VARIABLE + " is not an email address");
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new Refused(
      PASSWORD_VARIABLE + " must be at least " + MIN_PASSWORD_LENGTH + " characters"
    );
  }

  const existing = await prisma.user.findUnique({ where: { email } });

  // A doctor or an admin keeps their account exactly as it is.
  if (existing && existing.role !== "PATIENT") {
    throw new Refused(
      EMAIL_VARIABLE +
        " already belongs to a " +
        existing.role.toLowerCase() +
        " account, so nothing was changed"
    );
  }

  const passwordHash = await bcrypt.hash(password, 10);

  if (existing) {
    // The role is checked again in the write, so a row that became staff a
    // moment ago is not touched.
    const updated = await prisma.user.updateMany({
      where: { id: existing.id, role: "PATIENT" },
      data: {
        passwordHash,
        tokenVersion: { increment: 1 },
        deletionRequestedAt: null,
        deletionDueAt: null,
      },
    });
    if (updated.count === 0) {
      throw new Refused(
        EMAIL_VARIABLE + " no longer belongs to a patient account, so nothing was changed"
      );
    }
    console.log("review-accounts: reviewer login updated");
    return;
  }

  await prisma.user.create({
    data: {
      email,
      name: REVIEWER_NAME,
      role: "PATIENT",
      passwordHash,
    },
  });
  console.log("review-accounts: reviewer login created");
}

main()
  .catch((e: unknown) => {
    // Only a short reason is printed: never the error object, which a driver
    // may fill with query details.
    if (e instanceof Refused) {
      console.error("review-accounts: " + e.message);
    } else {
      const code = (e as { code?: unknown } | null)?.code;
      console.error(
        "review-accounts: failed (" +
          (e instanceof Error ? e.name : "error") +
          (typeof code === "string" ? " " + code : "") +
          ")"
      );
    }
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
