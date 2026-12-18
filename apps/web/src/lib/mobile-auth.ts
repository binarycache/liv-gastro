import { createHmac, timingSafeEqual } from "crypto";
import { NextRequest } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "./auth";
import { store } from "./store";
import { accountState } from "./account-deletion";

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

/**
 * A token version as a number. A credential from before versions existed
 * carries none, which counts as version 0; anything that is not a number
 * becomes NaN, which never equals a stored version.
 */
function asVersion(value: unknown): number {
  if (value === undefined || value === null) return 0;
  if (typeof value === "number") return value;
  if (typeof value === "string" && value.trim() !== "") return Number(value);
  return Number.NaN;
}

/**
 * The one place that decides who a request is, for the Bearer token and the
 * web cookie alike. The credential proves who signed in and under which token
 * version; the database says what that person may do now. A missing row or a
 * version that differs from the row's (the password changed since sign-in), or
 * an account waiting to be deleted, refuses the request; role and doctor link
 * come from the row.
 */
async function userForCredential(
  id: string,
  credentialVersion: unknown
): Promise<MobileUser | null> {
  const row = await store.getUserById(id);
  if (!row) return null;
  if (asVersion(row.tokenVersion) !== asVersion(credentialVersion)) return null;
  // An account waiting to be deleted is signed out on every route.
  if (accountState(row) !== "active") return null;
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    doctorId: row.doctorId ?? null,
  };
}

/** Cookie session (web) or Bearer mobile token. */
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
