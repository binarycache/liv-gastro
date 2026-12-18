import { createHmac, timingSafeEqual } from "crypto";
import { NextRequest } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions, userForCredential } from "./auth";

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

/**
 * The signed claims of a token and the token version it carries as written
 * (the one rule that turns it into a number is userForCredential's).
 */
function readMobileToken(
  token: string
): (MobileUser & { tokenVersion: unknown }) | null {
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
      tokenVersion: payload.tv,
    };
  } catch {
    return null;
  }
}

/**
 * The one place that decides who a request is, for the Bearer token and the
 * web cookie alike. Both go through userForCredential: the credential proves
 * who signed in, the database says what that person may do now. Every page and
 * route asks this, never the cookie on its own.
 *
 * Cookie session (web) or Bearer mobile token.
 */
export async function getRequestUser(
  req?: NextRequest | Request
): Promise<MobileUser | null> {
  if (req) {
    const header = req.headers.get("authorization") || "";
    const match = header.match(/^Bearer\s+(.+)$/i);
    if (match?.[1]) {
      const claims = readMobileToken(match[1].trim());
      if (!claims) return null;
      return userForCredential(claims.id, claims.tokenVersion);
    }
  }
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return null;
  return userForCredential(session.user.id, session.user.tokenVersion);
}
