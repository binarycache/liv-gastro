import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

const DEFAULT_TIMES = ["09:00", "10:30", "12:00", "14:00", "15:30", "17:00"];

function nextDates(count: number): string[] {
  const out: string[] = [];
  const today = new Date();
  for (let i = 1; i <= count; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() + i);
    out.push(d.toISOString().slice(0, 10));
  }
  return out;
}

async function main() {
  // Plans (fixed ids)
  const plans = [
    {
      id: "health-checkup",
      name: "Yearly Health Checkup",
      description:
        "Comprehensive annual health screening with lab tests and specialist consultations.",
      price: 299,
      durationMonths: 12,
      features: [
        "Full body health screening",
        "Blood panel & lab tests (40+ parameters)",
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
      price: 149,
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
  console.log(`Seeded ${plans.length} plans`);

  // Doctors
  const doctors = [
    {
      name: "Dr. Sarah Mitchell",
      specialty: "General Physician",
      bio: "Family medicine specialist focused on preventive care and chronic disease management.",
      experienceYears: 12,
      qualifications: "MBBS, MD - Family Medicine",
      fee: 60,
      imageColor: "#338cff",
    },
    {
      name: "Dr. James Carter",
      specialty: "Cardiologist",
      bio: "Interventional cardiologist with expertise in heart disease prevention and treatment.",
      experienceYears: 18,
      qualifications: "MBBS, MD, DM - Cardiology",
      fee: 120,
      imageColor: "#11a887",
    },
    {
      name: "Dr. Emily Rodriguez",
      specialty: "Pediatrician",
      bio: "Pediatrician dedicated to child health, growth monitoring, and immunization.",
      experienceYears: 9,
      qualifications: "MBBS, MD - Pediatrics",
      fee: 70,
      imageColor: "#f59e0b",
    },
    {
      name: "Dr. Michael Chen",
      specialty: "Dermatologist",
      bio: "Dermatologist treating skin, hair, and nail conditions with modern therapies.",
      experienceYears: 11,
      qualifications: "MBBS, MD - Dermatology",
      fee: 85,
      imageColor: "#8b5cf6",
    },
    {
      name: "Dr. Anita Patel",
      specialty: "Gastroenterologist",
      bio: "Gastroenterologist specializing in digestive health and endoscopic procedures.",
      experienceYears: 15,
      qualifications: "MBBS, MD, DM - Gastroenterology",
      fee: 110,
      imageColor: "#ef4444",
    },
    {
      name: "Dr. Robert Kim",
      specialty: "Orthopedic",
      bio: "Orthopedic surgeon treating bone, joint, and sports injuries.",
      experienceYears: 14,
      qualifications: "MBBS, MS - Orthopedics",
      fee: 95,
      imageColor: "#0ea5e9",
    },
  ];

  for (const d of doctors) {
    const existing = await prisma.doctor.findFirst({ where: { name: d.name } });
    if (existing) {
      await prisma.doctor.update({ where: { id: existing.id }, data: d });
    } else {
      await prisma.doctor.create({ data: d });
    }
  }
  console.log(`Seeded ${doctors.length} doctors`);

  // Schedule slots
  const allDoctors = await prisma.doctor.findMany();
  const dates = nextDates(5);
  let slotCount = 0;
  for (const doc of allDoctors) {
    const rows = dates.flatMap((date) =>
      DEFAULT_TIMES.map((time) => ({
        doctorId: doc.id,
        date,
        time,
      }))
    );
    const created = await prisma.scheduleSlot.createMany({
      data: rows,
      skipDuplicates: true,
    });
    slotCount += created.count;
  }
  console.log(`Seeded ${slotCount} schedule slots`);

  // Users
  const adminHash = bcrypt.hashSync("admin123", 10);
  const patientHash = bcrypt.hashSync("patient123", 10);

  await prisma.user.upsert({
    where: { email: "admin@livgastro.com" },
    update: { passwordHash: adminHash, role: "ADMIN", name: "Clinic Admin" },
    create: {
      email: "admin@livgastro.com",
      name: "Clinic Admin",
      passwordHash: adminHash,
      role: "ADMIN",
    },
  });

  await prisma.user.upsert({
    where: { email: "patient@livgastro.com" },
    update: { passwordHash: patientHash, role: "PATIENT" },
    create: {
      email: "patient@livgastro.com",
      name: "Demo Patient",
      passwordHash: patientHash,
      role: "PATIENT",
      phone: "+1 555 0100",
    },
  });
  console.log("Seeded admin + demo patient users");
  console.log("  Admin:   admin@livgastro.com / admin123");
  console.log("  Patient: patient@livgastro.com / patient123");
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
