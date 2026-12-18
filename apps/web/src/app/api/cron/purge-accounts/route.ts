import { NextResponse } from "next/server";
import { purgeAccounts } from "@/lib/account-deletion";
import { isCronRequest } from "@/lib/cron-auth";

export const dynamic = "force-dynamic";

/**
 * Called once a day by Vercel Cron. Erases accounts whose 30 days are over and
 * the visit and plan records past their year. The answer is counts only.
 */
export async function GET(req: Request) {
  if (!isCronRequest(req)) {
    return NextResponse.json({ error: "Not allowed." }, { status: 401 });
  }
  const counts = await purgeAccounts(new Date());
  return NextResponse.json(counts);
}
