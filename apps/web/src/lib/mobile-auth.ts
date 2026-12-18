import { createHmac, timingSafeEqual } from "crypto";
import { NextRequest } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "./auth";
import { store } from "./store";

export type MobileUser = {
  id: string;
  email: string;
  name: string;
  role: string;
  doctorId?: string | null;
};

type TokenPayload = MobileUser & { exp: number; tv?: number };

function secret() {
  const s = process.env.NEXTAUTH_SECRET;
  if (!s) throw new Error("NEXTAUTH_SECRET is not set");
  return s;
}

function b64url(input: Buffer | string) {
  return Buffer.from(input)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

function fromB64url(input: string) {
  const pad = input.length % 4 === 0 ? "" : "=".repeat(4 - (input.length % 4));
  return Buffer.from(input.replace(/-/g, "+").replace(/_/g, "/") + pad, "base64");
}

export function signMobileToken(
  user: MobileUser,
  days = 30,
  tokenVersion = 0
): string {
  const payload: TokenPayload = {
    ...user,
    tv: tokenVersion,
    exp: Math.floor(Date.now() / 1000) + days * 24 * 60 * 60,
  };
  const body = b64url(JSON.stringify(payload));
  const sig = createHmac("sha256", secret()).update(body).digest();
  return `${body}.${b64url(sig)}`;
}

/** The signed claims of a token, with the token version it was signed under. */
function readMobileToken(
  token: string
): (MobileUser & { tokenVersion: number }) | null {
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const expected = createHmac("sha256", secret()).update(body).digest();
  const actual = fromB64url(sig);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
    return null;
  }
  try {
    const payload = JSON.parse(fromB64url(body).toString("utf8")) as TokenPayload;
    if (!payload?.id || !payload.exp || payload.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return {
      id: payload.id,
      email: payload.email,
      name: payload.name,
      role: payload.role,
      doctorId: payload.doctorId ?? null,
      tokenVersion: typeof payload.tv === "number" ? payload.tv : 0,
    };
  } catch {
    return null;
  }
}

/** The signed claims of a token, or null when it is forged or expired. */
export function verifyMobileToken(token: string): MobileUser | null {
  const claims = readMobileToken(token);
  if (!claims) return null;
  const { tokenVersion: _tokenVersion, ...user } = claims;
  void _tokenVersion;
  return user;
}

/** Cookie session (web) or Bearer mobile token. */
export async function getRequestUser(
  req?: NextRequest | Request
): Promise<MobileUser | null> {
  if (req) {
    const header = req.headers.get("authorization") || "";
    const match = header.match(/^Bearer\s+(.+)$/i);
    if (match?.[1]) {
      // The token proves who signed in; the database says what that person
      // may do now. Role and doctor link come from the row; a deleted user or
      // a token from before a password change is refused.
      const claims = readMobileToken(match[1].trim());
      if (!claims) return null;
      const row = await store.getUserById(claims.id);
      if (!row) return null;
      if ((row.tokenVersion ?? 0) !== claims.tokenVersion) return null;
      return {
        id: row.id,
        email: row.email,
        name: row.name,
        role: row.role,
        doctorId: row.doctorId ?? null,
      };
    }
  }
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return null;
  return {
    id: session.user.id,
    email: session.user.email ?? "",
    name: session.user.name ?? "",
    role: String(session.user.role ?? "PATIENT"),
    doctorId: session.user.doctorId ?? null,
  };
}
