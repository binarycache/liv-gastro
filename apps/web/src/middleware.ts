import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getToken } from "next-auth/jwt";

/**
 * A first filter for the admin and patient areas, nothing more. It runs on the
 * Edge and reads only the cookie, never the user row, so it cannot tell a
 * cookie the server now refuses (password changed, account erased or waiting
 * for deletion) from a valid one. The pages and routes ask the real sign-in
 * check themselves. /login and /register are never redirected: a person with a
 * cookie the server refuses must still be able to sign in again.
 */
export async function middleware(req: NextRequest) {
  const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET });
  const { pathname } = req.nextUrl;

  const isAdminPath = pathname.startsWith("/admin");
  const isPatientArea = pathname.startsWith("/appointments");

  if (isAdminPath) {
    if (!token) {
      const url = new URL("/login", req.url);
      url.searchParams.set("callbackUrl", pathname);
      return NextResponse.redirect(url);
    }
    if (token.role !== "ADMIN" && token.role !== "DOCTOR") {
      return NextResponse.redirect(new URL("/", req.url));
    }
    return NextResponse.next();
  }

  if (isPatientArea) {
    if (!token) {
      const url = new URL("/login", req.url);
      url.searchParams.set("callbackUrl", pathname);
      return NextResponse.redirect(url);
    }
    return NextResponse.next();
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/admin/:path*", "/appointments/:path*"],
};
