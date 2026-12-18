import { NextResponse } from "next/server";
import { store } from "@/lib/store";
import { getRequestUser } from "@/lib/mobile-auth";

export const dynamic = "force-dynamic";

/** The signed-in user, with their doctor record when they are a doctor. */
export async function GET(req: Request) {
  const user = await getRequestUser(req);
  if (!user) {
    return NextResponse.json({ error: "Login required." }, { status: 401 });
  }

  const row = await store.getUserWithDoctor(user.id);
  if (!row) {
    return NextResponse.json({ error: "Login required." }, { status: 401 });
  }

  const doctor =
    row.role === "DOCTOR" && row.doctor
      ? {
          id: row.doctor.id,
          name: row.doctor.name,
          slug: row.doctor.slug ?? null,
          specialty: row.doctor.specialty,
          bio: row.doctor.bio,
          experienceYears: row.doctor.experienceYears,
          qualifications: row.doctor.qualifications,
          fee: row.doctor.fee,
          imageColor: row.doctor.imageColor,
          registrationNumber: row.doctor.registrationNumber ?? null,
        }
      : null;

  return NextResponse.json({
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    doctorId: row.doctorId ?? null,
    // The phone the clinic has for this person, so the app can prefill it.
    phone: row.phone ?? null,
    doctor,
  });
}
