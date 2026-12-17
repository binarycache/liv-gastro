import { afterEach, vi } from "vitest";
import { getServerSession } from "next-auth";

// mobile-auth signs Bearer tokens with NEXTAUTH_SECRET, so tests need one.
process.env.NEXTAUTH_SECRET = "test-secret";

// Cookie sessions are off by default: getServerSession returns null unless a
// test overrides it (see mockServerSession in ./helpers). Every other
// next-auth export stays the real one.
vi.mock("next-auth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("next-auth")>();
  return {
    ...actual,
    getServerSession: vi.fn(async () => null),
  };
});

afterEach(() => {
  const mocked = vi.mocked(getServerSession);
  mocked.mockReset();
  mocked.mockResolvedValue(null as never);
});
