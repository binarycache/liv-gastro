/**
 * The doctors' own logins, one per doctor slug.
 *
 * Run with "npm run db:doctors" (tsx prisma/doctor-accounts.ts). Email and
 * password come from the environment, never from this file:
 *   DOCTOR_SHIVAM_EMAIL, DOCTOR_SHIVAM_PASSWORD
 *   DOCTOR_AKANKSHA_EMAIL, DOCTOR_AKANKSHA_PASSWORD
 *
 * The script only upserts. It never deletes, and it never touches a patient:
 * if a patient already uses a doctor's email, that row is left exactly as it
 * is and the doctor login is skipped with a message. Passwords are hashed with
 * bcrypt and are never printed or logged.
 */
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

type DoctorAccount = {
  /** Doctor.slug, the stable name of the doctor in the database. */
  slug: string;
  /** The name to show if the login has to be created. */
  name: string;
  emailVariable: string;
  passwordVariable: string;
};

const ACCOUNTS: DoctorAccount[] = [
  {
    slug: "dr-shivam-bajpai",
    name: "Dr. Shivam Bajpai",
    emailVariable: "DOCTOR_SHIVAM_EMAIL",
    passwordVariable: "DOCTOR_SHIVAM_PASSWORD",
  },
  {
    slug: "dr-akanksha-gupta-bajpai",
    name: "Dr. Akanksha Gupta Bajpai",
    emailVariable: "DOCTOR_AKANKSHA_EMAIL",
    passwordVariable: "DOCTOR_AKANKSHA_PASSWORD",
  },
];

async function main() {
  let created = 0;

  for (const account of ACCOUNTS) {
    const email = (process.env[account.emailVariable] ?? "").trim().toLowerCase();
    const password = process.env[account.passwordVariable] ?? "";

    if (!email || !password) {
      console.warn(
        "doctor-accounts: " +
          account.slug +
          " skipped, " +
          account.emailVariable +
          " and " +
          account.passwordVariable +
          " must both be set"
      );
      continue;
    }

    const doctor = await prisma.doctor.findUnique({ where: { slug: account.slug } });
    if (!doctor) {
      console.warn(
        "doctor-accounts: " + account.slug + " skipped, no doctor with that slug"
      );
      continue;
    }

    // A patient who already uses this email keeps their account untouched.
    const byEmail = await prisma.user.findUnique({ where: { email } });
    if (byEmail && byEmail.role !== "DOCTOR") {
      console.warn(
        "doctor-accounts: " +
          account.slug +
          " skipped, " +
          email +
          " already belongs to a " +
          byEmail.role.toLowerCase() +
          " account"
      );
      continue;
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const linked = await prisma.user.findUnique({ where: { doctorId: doctor.id } });

    if (linked) {
      await prisma.user.update({
        where: { id: linked.id },
        data: {
          email,
          name: doctor.name,
          role: "DOCTOR",
          doctorId: doctor.id,
          passwordHash,
        },
      });
      console.log("doctor-accounts: " + account.slug + " updated");
      continue;
    }

    if (byEmail) {
      await prisma.user.update({
        where: { id: byEmail.id },
        data: {
          name: doctor.name,
          role: "DOCTOR",
          doctorId: doctor.id,
          passwordHash,
        },
      });
      console.log("doctor-accounts: " + account.slug + " linked");
      continue;
    }

    await prisma.user.create({
      data: {
        email,
        name: doctor.name,
        role: "DOCTOR",
        doctorId: doctor.id,
        passwordHash,
      },
    });
    created += 1;
    console.log("doctor-accounts: " + account.slug + " created");
  }

  console.log(
    "doctor-accounts: " + ACCOUNTS.length + " doctors checked, " + created + " created"
  );
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
