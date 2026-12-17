import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { store } from "@/lib/store";
import { getRequestUser } from "@/lib/mobile-auth";

export const dynamic = "force-dynamic";

/** The shortest password the app accepts. */
const MIN_PASSWORD_LENGTH = 8;

/**
 * Change the signed-in user's own password. The account comes from the
 * verified session or Bearer token, never from the body, so an id or email in
 * the body changes nothing but the caller's own hash.
 */
export async function POST(req: Request) {
  const user = await getRequestUser(req);
  if (!user) {
    return NextResponse.json({ error: "Login required." }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  if (body === null || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json(
      { error: "A JSON object is required." },
      { status: 400 }
    );
  }
  const { currentPassword, newPassword } = body as Record<string, unknown>;

  if (typeof currentPassword !== "string" || typeof newPassword !== "string") {
    return NextResponse.json(
      { error: "currentPassword and newPassword are required." },
      { status: 400 }
    );
  }
  if (newPassword.length < MIN_PASSWORD_LENGTH) {
    return NextResponse.json(
      { error: "The new password must be at least 8 characters." },
      { status: 400 }
    );
  }

  const row = await store.getUserById(user.id);
  if (!row?.passwordHash) {
    return NextResponse.json(
      { error: "This account has no password to change." },
      { status: 400 }
    );
  }

  const ok = await bcrypt.compare(currentPassword, row.passwordHash);
  if (!ok) {
    return NextResponse.json(
      { error: "The current password is not right." },
      { status: 400 }
    );
  }

  const passwordHash = await bcrypt.hash(newPassword, 10);
  await store.updateUserPassword(row.id, passwordHash);

  return NextResponse.json({ success: true });
}
