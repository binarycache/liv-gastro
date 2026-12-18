import { isGoogleAuthEnabled } from "@/lib/auth";
import LoginForm from "./LoginForm";

/** What the sign-in page says when another step sent the person back with ?error=. */
const NOTICES: Record<string, string> = {
  UsePassword:
    "An account with this email already exists. Sign in with your email and password.",
  // next-auth sends a refused Google sign-in back here (unverified email, staff account).
  AccessDenied:
    "This Google account cannot be used here. Sign in with your email and password.",
};

/** Any other error next-auth sends here (the page only ever shows one of these fixed lines). */
const OTHER_NOTICE = "Sign-in did not work. Please try again.";

export default function LoginPage({
  searchParams,
}: {
  searchParams?: { error?: string | string[] };
}) {
  const code = Array.isArray(searchParams?.error)
    ? searchParams?.error[0]
    : searchParams?.error;
  const notice = !code
    ? undefined
    : Object.hasOwn(NOTICES, code)
      ? NOTICES[code]
      : OTHER_NOTICE;
  return <LoginForm googleEnabled={isGoogleAuthEnabled()} notice={notice} />;
}
