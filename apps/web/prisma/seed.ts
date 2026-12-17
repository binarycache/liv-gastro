import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { AKANKSHA_TIMES, SHIVAM_TIMES } from "../src/lib/clinic-hours";

const prisma = new PrismaClient();

function nextDates(count: number): string[] {
  const out: string[] = [];
  const today = new Date();
  for (let i = 1; i <= count; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() + i);
    const day = d.getDay();
    if (day === 0) continue; // clinic closed Sunday
    out.push(d.toISOString().slice(0, 10));
    if (out.length >= count) break;
    if (i > count + 7) break;
  }
  // ensure we have enough weekdays
  let offset = 1;
  while (out.length < count) {
    const d = new Date(today);
    d.setDate(today.getDate() + offset);
    offset += 1;
    if (d.getDay() === 0) continue;
    const iso = d.toISOString().slice(0, 10);
    if (!out.includes(iso)) out.push(iso);
  }
  return out;
}

async function main() {
  const plans = [
    {
      id: "health-checkup",
      name: "Yearly Health Checkup",
      description:
        "Comprehensive annual health screening with lab tests and specialist consultations.",
      price: 4999,
      durationMonths: 12,
      features: [
        "Full body health screening",
        "Blood panel & lab tests",
        "ECG & blood pressure monitoring",
        "2 specialist consultations",
        "Personalized health report",
        "Priority appointment booking",
      ],
      highlights: ["Annual", "Most Popular"],
    },
    {
      id: "vaccination",
      name: "Yearly Vaccination Plan",
      description:
        "Stay protected all year with scheduled vaccinations for the whole family.",
      price: 2499,
      durationMonths: 12,
      features: [
        "Seasonal flu vaccination",
        "Travel & booster vaccinations",
        "Vaccination reminders & tracking",
        "Family coverage (up to 4 members)",
        "Digital vaccination certificate",
        "Home vaccination on request",
      ],
      highlights: ["Annual", "Family Plan"],
    },
  ];

  for (const p of plans) {
    await prisma.plan.upsert({
      where: { id: p.id },
      update: p,
      create: p,
    });
  }
  console.log(`Seeded ${plans.length} plans (INR)`);

  // Remove scaffold placeholder doctors (keep appointments clean on fresh seed)
  await prisma.appointment.deleteMany();
  await prisma.scheduleSlot.deleteMany();
  await prisma.user.updateMany({ data: { doctorId: null } });
  await prisma.doctor.deleteMany();

  const shivam = await prisma.doctor.create({
    data: {
      name: "Dr. Shivam Bajpai",
      slug: "dr-shivam-bajpai",
      specialty: "Hepatologist & Interventional Gastroenterologist",
      bio: "Consultant Hepatologist & Interventional Gastroenterologist at Regency Hospital Lucknow. Ex Consultant Apollo Hospital, Bhubaneswar. Expert in GI and liver care including endoscopy, ERCP, and chronic liver disease.",
      experienceYears: 6,
      qualifications: "MBBS, MD, DM (Hepatology)",
      fee: 600,
      imageColor: "#002C5D",
    },
  });

  const akanksha = await prisma.doctor.create({
    data: {
      name: "Dr. Akanksha Gupta Bajpai",
      slug: "dr-akanksha-gupta-bajpai",
      specialty: "Consulting Physician & Diabetologist",
      bio: "Consulting Physician and Diabetologist at Regency Hospital Lucknow. Fellowship in Diabetes (U.K.). Experienced in diabetes, infectious disease, and general medicine.",
      experienceYears: 9,
      qualifications: "MBBS, DNB, Fellowship in Diabetes (U.K.)",
      fee: 500,
      imageColor: "#39CABB",
    },
  });
  console.log("Seeded 2 LivGastro doctors");

  const dates = nextDates(5);
  let slotCount = 0;
  for (const date of dates) {
    const shivamRows = SHIVAM_TIMES.map((time) => ({
      doctorId: shivam.id,
      date,
      time,
    }));
    const akankshaRows = AKANKSHA_TIMES.map((time) => ({
      doctorId: akanksha.id,
      date,
      time,
    }));
    const created = await prisma.scheduleSlot.createMany({
      data: [...shivamRows, ...akankshaRows],
      skipDuplicates: true,
    });
    slotCount += created.count;
  }
  console.log(`Seeded ${slotCount} schedule slots`);

  const adminHash = bcrypt.hashSync("admin123", 10);
  const doctorHash = bcrypt.hashSync("doctor123", 10);
  const patientHash = bcrypt.hashSync("patient123", 10);

  await prisma.user.upsert({
    where: { email: "admin@livgastro.com" },
    update: {
      passwordHash: adminHash,
      role: "ADMIN",
      name: "Clinic Admin",
      doctorId: null,
    },
    create: {
      email: "admin@livgastro.com",
      name: "Clinic Admin",
      passwordHash: adminHash,
      role: "ADMIN",
    },
  });

  await prisma.user.upsert({
    where: { email: "shivam@livgastro.com" },
    update: {
      passwordHash: doctorHash,
      role: "DOCTOR",
      name: "Dr. Shivam Bajpai",
      doctorId: shivam.id,
    },
    create: {
      email: "shivam@livgastro.com",
      name: "Dr. Shivam Bajpai",
      passwordHash: doctorHash,
      role: "DOCTOR",
      doctorId: shivam.id,
    },
  });

  await prisma.user.upsert({
    where: { email: "akanksha@livgastro.com" },
    update: {
      passwordHash: doctorHash,
      role: "DOCTOR",
      name: "Dr. Akanksha Gupta Bajpai",
      doctorId: akanksha.id,
    },
    create: {
      email: "akanksha@livgastro.com",
      name: "Dr. Akanksha Gupta Bajpai",
      passwordHash: doctorHash,
      role: "DOCTOR",
      doctorId: akanksha.id,
    },
  });

  await prisma.user.upsert({
    where: { email: "patient@livgastro.com" },
    update: {
      passwordHash: patientHash,
      role: "PATIENT",
      doctorId: null,
    },
    create: {
      email: "patient@livgastro.com",
      name: "Demo Patient",
      passwordHash: patientHash,
      role: "PATIENT",
      phone: "+91 8005075789",
    },
  });

  console.log("Seeded users:");
  console.log("  Admin:    admin@livgastro.com / admin123");
  console.log("  Doctor:   shivam@livgastro.com / doctor123");
  console.log("  Doctor:   akanksha@livgastro.com / doctor123");
  console.log("  Patient:  patient@livgastro.com / patient123");
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
