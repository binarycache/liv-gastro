import { vi, type Mock } from "vitest";
import { getServerSession } from "next-auth";
import { signMobileToken, type MobileUser } from "@/lib/mobile-auth";

/** Shape of the cookie session the mocked getServerSession returns. */
export type TestServerSession = {
  user?: {
    id?: string;
    email?: string | null;
    name?: string | null;
    role?: string;
    doctorId?: string | null;
  };
} | null;

/** A valid mobile user; override any field per test. */
export const defaultTestUser: MobileUser = {
  id: "user_test_1",
  email: "patient@example.com",
  name: "Test Patient",
  role: "PATIENT",
  doctorId: null,
};

/** Sign a mobile Bearer token with the test NEXTAUTH_SECRET. */
export function makeMobileToken(
  user: Partial<MobileUser> = {},
  days = 30
): string {
  return signMobileToken({ ...defaultTestUser, ...user }, days);
}

export type TestRequestOptions = {
  method?: string;
  /** JSON body; serialized and sent with content-type application/json. */
  body?: unknown;
  /** Raw Bearer token to send. */
  token?: string;
  /** Build and send a Bearer token for this user instead of `token`. */
  user?: Partial<MobileUser>;
  headers?: Record<string, string>;
};

/**
 * Build a Request for a route handler.
 *
 * `makeRequest("/api/plans")` is a plain GET with no auth.
 * `makeRequest("/api/appointments", { method: "POST", body, user: { id: "u1" } })`
 * sends a JSON body plus an `Authorization: Bearer` header signed by
 * `signMobileToken`.
 */
export function makeRequest(
  path: string,
  options: TestRequestOptions = {}
): Request {
  const { method = "GET", body, token, user, headers = {} } = options;
  const requestHeaders = new Headers(headers);

  const bearer = token ?? (user ? makeMobileToken(user) : undefined);
  if (bearer) requestHeaders.set("authorization", `Bearer ${bearer}`);

  const init: RequestInit = { method, headers: requestHeaders };
  if (body !== undefined) {
    requestHeaders.set("content-type", "application/json");
    init.body = JSON.stringify(body);
  }

  return new Request(new URL(path, "http://localhost:3000"), init);
}

/** The mocked `getServerSession`, for assertions. */
export function getServerSessionMock(): Mock {
  return getServerSession as unknown as Mock;
}

/**
 * Make the mocked `getServerSession` return `session`. It returns null by
 * default (see setup.ts), so call this only when a test needs a cookie session.
 */
export function mockServerSession(
  session: TestServerSession = null
): Mock {
  const mocked = getServerSessionMock();
  mocked.mockResolvedValue(session);
  return mocked;
}
