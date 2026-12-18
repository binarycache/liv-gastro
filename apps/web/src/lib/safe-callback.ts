/** Where a sign-in goes when there is no safe place to send the person back to. */
export const AFTER_LOGIN = "/after-login";

/**
 * The page to go to after signing in, from the ?callbackUrl= of the sign-in
 * page. Only a path on this site is kept: one leading "/", not "//" and not
 * "/\" (a browser reads both as another host), and no backslash or control
 * character anywhere (a browser drops tabs and line breaks from a URL, so
 * "/<tab>/host" would also become "//host"). Anything else, another origin, a
 * javascript: URL or nothing, goes to the after-login page, which sends staff
 * to /admin and patients to /appointments.
 */
export function safeCallbackUrl(raw: string | null | undefined): string {
  if (typeof raw !== "string") return AFTER_LOGIN;
  if (!raw.startsWith("/") || raw.startsWith("//")) return AFTER_LOGIN;
  // eslint-disable-next-line no-control-regex
  if (/[\\\u0000-\u001f\u007f]/.test(raw)) return AFTER_LOGIN;
  return raw;
}
