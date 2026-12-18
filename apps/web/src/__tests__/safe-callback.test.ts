import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// Row s1.c3, security finding F17: the website's sign-in form follows
// ?callbackUrl= after signing in. It may follow only a path on this site (one
// leading "/"); anything else ("//host", "/\host", another origin, a
// javascript: URL, nothing) goes to the normal after-login page, which sends
// staff to /admin and patients to /appointments.
//
// The form is a client component with no DOM in this suite, so the rule is
// tested as the pure helper the form calls: safeCallbackUrl, exported from
// apps/web/src/lib/safe-callback.ts. The module is loaded by name, so before
// it exists every test fails on the missing module and nothing else.

const SAFE_CALLBACK = "@/lib/safe-callback";

async function safeCallbackUrl(value: string): Promise<unknown> {
  const spec: string = SAFE_CALLBACK;
  const mod = await import(/* @vite-ignore */ spec);
  if (typeof mod.safeCallbackUrl !== "function") {
    throw new Error(SAFE_CALLBACK + " exports no safeCallbackUrl");
  }
  return mod.safeCallbackUrl(value);
}

const AFTER_LOGIN = "/after-login";

describe("safeCallbackUrl: only a path on this site is followed", () => {
  it.each(["/appointments", "/admin/schedules"])("%s is kept as it is", async (path) => {
    expect(await safeCallbackUrl(path)).toBe(path);
  });

  it.each<[string, string]>([
    ["a protocol-relative URL to another host", "//evil.example"],
    ["a slash and a backslash (browsers read it as //)", "/\\evil.example"],
    ["another origin", "https://evil.example"],
    ["a javascript: URL", "javascript:alert(1)"],
    ["nothing", ""],
  ])("%s (%j) goes to /after-login", async (_label, value) => {
    expect(await safeCallbackUrl(value)).toBe(AFTER_LOGIN);
  });
});

describe("LoginForm uses the helper", () => {
  it("apps/web/src/app/login/LoginForm.tsx imports safeCallbackUrl from @/lib/safe-callback and calls it", () => {
    const path = fileURLToPath(new URL("../app/login/LoginForm.tsx", import.meta.url));
    const source = readFileSync(path, "utf8");

    expect(source).toMatch(/import\s*\{[^}]*\bsafeCallbackUrl\b[^}]*\}\s*from\s*["']@\/lib\/safe-callback["']/);
    expect(source).toMatch(/\bsafeCallbackUrl\(/);
  });
});
