import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { store } from "@/lib/store";
import { accountState } from "@/lib/account-deletion";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const { name, email, password, phone } = body;

  if (!name || !email || !password) {
    return NextResponse.json(
      { error: "Name, email, and password are required." },
      { status: 400 }
    );
  }
  if (String(password).length < 6) {
    return NextResponse.json(
      { error: "Password must be at least 6 characters." },
      { status: 400 }
    );
  }

  const existing = await store.getUserByEmail(email);
  if (existing && accountState(existing) === "pending") {
    return NextResponse.json(
      { error: "This account is scheduled for deletion. Sign in to keep it." },
      { status: 409 }
    );
  }
  if (existing) {
    return NextResponse.json(
      { error: "An account with this email already exists." },
      { status: 409 }
    );
  }

  const hash = bcrypt.hashSync(String(password), 10);
  const user = await store.createUser({
    email,
    name,
    passwordHash: hash,
    role: "PATIENT",
    phone,
  });

  return NextResponse.json(
    { id: user.id, email: user.email, name: user.name, role: user.role },
    { status: 201 }
  );
}
