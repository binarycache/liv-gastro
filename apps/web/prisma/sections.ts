/**
 * The clinic's three sections, the doctors who work in them, and the doctors'
 * medical council registration numbers.
 *
 * Run with "npm run db:sections" (tsx prisma/sections.ts). It only upserts:
 * nothing is deleted, so hand-added sections, links and appointments survive.
 * The wording of the taglines and conditions comes from the doctors' own pages
 * under docs/_scrape/text; no medical claim is invented here.
 */
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

type Section = {
  id: string;
  name: string;
  shortName: string;
  tagline: string;
  conditions: string[];
  sortOrder: number;
  /** The doctor who leads the section, by Doctor.slug. */
  doctorSlug: string;
};

const SECTIONS: Section[] = [
  {
    id: "diabetes",
    name: "Diabetes Care",
    shortName: "Diabetes",
    tagline: "Diabetes and thyroid care with Dr. Akanksha Gupta Bajpai",
    conditions: [
      "Diabetes",
      "Blood Pressure/Cholesterol",
      "Thyroid Disorder",
      "Anemia",
      "Fever/Cough/Cold",
      "Adult Vaccination",
    ],
    sortOrder: 0,
    doctorSlug: "dr-akanksha-gupta-bajpai",
  },
  {
    id: "gastro-liver",
    name: "Gastroenterology & Hepatology",
    shortName: "Gastro & Liver",
    tagline: "Liver and digestive care with Dr. Shivam Bajpai",
    conditions: [
      "Jaundice",
      "Hepatitis A,B,C,E",
      "Fatty liver",
      "Alcoholic liver disease",
      "Ascites",
      "Pancreatitis",
      "Gall stone,CBD stone",
      "IBS,IBD,Chronic Diarrhea",
      "Gastritis",
      "Constipation",
    ],
    sortOrder: 1,
    doctorSlug: "dr-shivam-bajpai",
  },
  {
    id: "general-physician",
    name: "General Medicine",
    shortName: "General Physician",
    tagline: "Comprehensive general medical care with Dr. Akanksha Gupta Bajpai",
    conditions: [
      "Fever, cold, cough",
      "Anemia",
      "Blood pressure, cholesterol",
      "Thyroid disorder",
      "Asthma, pneumonia",
      "COPD, dengue",
      "Typhoid, malaria",
      "Tuberculosis (TB)",
      "Adult Vaccination",
      "Knee pain, back pain, joint pain",
    ],
    sortOrder: 2,
    doctorSlug: "dr-akanksha-gupta-bajpai",
  },
];

/** Medical council registration numbers, shown on video consults. */
const REGISTRATION_NUMBERS: Record<string, string> = {
  "dr-akanksha-gupta-bajpai": "DMC-72949",
  "dr-shivam-bajpai": "UPMC-67421",
};

async function main() {
  for (const section of SECTIONS) {
    const { doctorSlug, ...fields } = section;

    await prisma.department.upsert({
      where: { id: fields.id },
      update: {
        name: fields.name,
        shortName: fields.shortName,
        tagline: fields.tagline,
        conditions: fields.conditions,
        sortOrder: fields.sortOrder,
      },
      create: {
        id: fields.id,
        name: fields.name,
        shortName: fields.shortName,
        tagline: fields.tagline,
        conditions: fields.conditions,
        sortOrder: fields.sortOrder,
      },
    });

    const doctor = await prisma.doctor.findUnique({ where: { slug: doctorSlug } });
    if (!doctor) {
      console.warn(
        "sections: no doctor with slug " + doctorSlug + ", skipped the link to " + fields.id
      );
      continue;
    }

    await prisma.doctorDepartment.upsert({
      where: {
        doctorId_departmentId: {
          doctorId: doctor.id,
          departmentId: fields.id,
        },
      },
      update: {},
      create: { doctorId: doctor.id, departmentId: fields.id },
    });
  }

  for (const [slug, registrationNumber] of Object.entries(REGISTRATION_NUMBERS)) {
    await prisma.doctor.updateMany({
      where: { slug },
      data: { registrationNumber },
    });
  }

  console.log("Sections: " + SECTIONS.length + " departments and their doctors are in place");
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
