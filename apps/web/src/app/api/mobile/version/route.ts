import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/** Minimum supported native app version (semver). */
export async function GET() {
  return NextResponse.json({
    minVersion: "1.0.0",
    latestVersion: "1.0.0",
    forceUpdate: false,
    message: "Update available in the store when a newer build ships.",
    apiBase: "https://liv-gastro.vercel.app",
  });
}
