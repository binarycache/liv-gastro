import { isGoogleAuthEnabled } from "@/lib/auth";
import LoginForm from "./LoginForm";

/** What the sign-in page says when another step sent the person back with ?error=. */
const NOTICES: Record<string, string> = {
  UsePassword:
    "An account with this email already exists. Sign in with your email and password.",
};

export default function LoginPage({
  searchParams,
}: {
  searchParams?: { error?: string | string[] };
}) {
  const code = Array.isArray(searchParams?.error)
    ? searchParams?.error[0]
    : searchParams?.error;
  const notice = code && Object.hasOwn(NOTICES, code) ? NOTICES[code] : undefined;
  return <LoginForm googleEnabled={isGoogleAuthEnabled()} notice={notice} />;
}
