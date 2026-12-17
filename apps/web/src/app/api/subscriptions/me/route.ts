import { NextResponse } from "next/server";
import { store } from "@/lib/store";
import { getRequestUser } from "@/lib/mobile-auth";

export const dynamic = "force-dynamic";

/** The signed-in patient's own subscriptions, newest first. */
export async function GET(req: Request) {
  const user = await getRequestUser(req);
  if (!user) {
    return NextResponse.json({ error: "Login required." }, { status: 401 });
  }
  return NextResponse.json(await store.getPatientSubscriptions(user.id));
}
