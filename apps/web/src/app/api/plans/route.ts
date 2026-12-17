import { NextResponse } from "next/server";
import { store } from "@/lib/store";

export const dynamic = "force-dynamic";

/** Public health plans for web + mobile. */
export async function GET() {
  return NextResponse.json(await store.getPlans());
}
