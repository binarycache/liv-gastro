import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { store } from "@/lib/store";
import { SPECIALTIES } from "@/lib/types";

export const dynamic = "force-dynamic";

/**
 * Every doctor, or with ?department=<id> only the doctors of that section.
 * An unknown section gives an empty list.
 */
export async function GET(req: Request) {
  const departmentId = new URL(req.url).searchParams.get("department");

  if (!departmentId) {
    return NextResponse.json(await store.getDoctors());
  }

  const doctors = await prisma.doctor.findMany({
    where: { departments: { some: { departmentId } } },
  });
  return NextResponse.json(doctors);
}

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session || session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const { name, specialty, bio, experienceYears, qualifications, fee, imageColor } =
    body;

  if (!name || !specialty) {
    return NextResponse.json(
      { error: "Name and specialty are required." },
      { status: 400 }
    );
  }
  if (!SPECIALTIES.includes(specialty)) {
    return NextResponse.json({ error: "Invalid specialty." }, { status: 400 });
  }

  const doctor = await store.addDoctor({
    name,
    specialty,
    bio: bio ?? "",
    experienceYears: Number(experienceYears) || 0,
    qualifications: qualifications ?? "",
    fee: Number(fee) || 0,
    imageColor: imageColor ?? "#338cff",
  });

  return NextResponse.json(doctor, { status: 201 });
}
