import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { readVideoSettings } from "@/lib/video-consult";

export const dynamic = "force-dynamic";

/** The doctor fields a patient sees on a section screen. */
const PUBLIC_DOCTOR = {
  id: true,
  slug: true,
  name: true,
  specialty: true,
  bio: true,
  experienceYears: true,
  qualifications: true,
  fee: true,
  imageColor: true,
  registrationNumber: true,
} as const;

/**
 * The clinic's sections, in tab order, each with its doctors. No login needed:
 * this is the same public information the website shows. Every section also
 * says whether video consults are set up (videoEnabled), so the app can tell
 * a patient before they book one; the settings themselves are never returned.
 */
export async function GET() {
  const departments = await prisma.department.findMany({
    orderBy: { sortOrder: "asc" },
    include: {
      doctors: {
        select: {
          doctor: { select: PUBLIC_DOCTOR },
        },
      },
    },
  });

  const videoEnabled = readVideoSettings() !== null;

  return NextResponse.json(
    departments.map((d) => ({
      id: d.id,
      name: d.name,
      shortName: d.shortName,
      tagline: d.tagline,
      conditions: d.conditions,
      sortOrder: d.sortOrder,
      videoEnabled,
      doctors: d.doctors.map((link) => link.doctor),
    }))
  );
}
