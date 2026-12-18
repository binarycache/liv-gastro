import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { store } from "@/lib/store";
import { signMobileToken } from "@/lib/mobile-auth";
import { keepAccountOnSignIn } from "@/lib/account-deletion";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const email = String(body.email || "").trim().toLowerCase();
  const password = String(body.password || "");

  if (!email || !password) {
    return NextResponse.json(
      { error: "Email and password are required." },
      { status: 400 }
    );
  }

  const user = await store.getUserByEmail(email);
  if (!user?.passwordHash) {
    return NextResponse.json(
      { error: "Invalid email or password." },
      { status: 401 }
    );
  }

  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) {
    return NextResponse.json(
      { error: "Invalid email or password." },
      { status: 401 }
    );
  }

  // The right password while the account waits to be deleted keeps it. An
  // account the purge erased in the meantime is refused like an unknown one.
  const kept = await keepAccountOnSignIn(user);
  if (!kept.ok) {
    return NextResponse.json(
      { error: "Invalid email or password." },
      { status: 401 }
    );
  }
  const restored = kept.restored;

  const mobileUser = {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    doctorId: user.doctorId ?? null,
  };

  const token = signMobileToken(mobileUser, 30, user.tokenVersion ?? 0);
  return NextResponse.json(
    restored ? { token, user: mobileUser, restored: true } : { token, user: mobileUser }
  );
}
