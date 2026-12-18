import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { store } from "@/lib/store";
import { getRequestUser } from "@/lib/mobile-auth";
import {
  VisitStillLiveError,
  requestAccountDeletion,
} from "@/lib/account-deletion";

export const dynamic = "force-dynamic";

/**
 * A patient asks to delete their own account. The account comes from the
 * verified token or session, never from the body. An account with a password
 * must send it again; a Google-only account has none and sends nothing.
 * Answers the date the account will be erased unless they sign in again.
 */
export async function POST(req: Request) {
  const user = await getRequestUser(req);
  if (!user) {
    return NextResponse.json({ error: "Login required." }, { status: 401 });
  }
  if (user.role !== "PATIENT") {
    return NextResponse.json(
      {
        error:
          "The clinic closes staff accounts. Please ask the clinic to close this one.",
      },
      { status: 403 }
    );
  }

  const body = await req.json().catch(() => null);
  const password =
    body !== null &&
    typeof body === "object" &&
    typeof (body as Record<string, unknown>).password === "string"
      ? ((body as Record<string, unknown>).password as string)
      : "";

  const row = await store.getUserById(user.id);
  if (!row) {
    return NextResponse.json({ error: "Login required." }, { status: 401 });
  }
  if (row.passwordHash) {
    const ok = password !== "" && (await bcrypt.compare(password, row.passwordHash));
    if (!ok) {
      return NextResponse.json(
        { error: "The password is not right." },
        { status: 401 }
      );
    }
  }

  let result: Awaited<ReturnType<typeof requestAccountDeletion>>;
  try {
    result = await requestAccountDeletion(user.id, new Date());
  } catch (err) {
    // A visit stayed live after every try to cancel it: nothing was changed.
    if (err instanceof VisitStillLiveError) {
      return NextResponse.json({ error: "Please try again." }, { status: 409 });
    }
    throw err;
  }
  if (!result.ok) {
    return result.reason === "not-patient"
      ? NextResponse.json(
          {
            error:
              "The clinic closes staff accounts. Please ask the clinic to close this one.",
          },
          { status: 403 }
        )
      : NextResponse.json({ error: "Login required." }, { status: 401 });
  }
  return NextResponse.json({ deletionDueAt: result.deletionDueAt.toISOString() });
}
