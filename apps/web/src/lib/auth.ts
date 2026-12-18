import type { NextAuthOptions, Session } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import GoogleProvider from "next-auth/providers/google";
import bcrypt from "bcryptjs";
import { store } from "./store";
import { accountState, keepAccountOnSignIn } from "./account-deletion";
import type { MobileUser } from "./mobile-auth";

const googleConfigured =
  Boolean(process.env.GOOGLE_CLIENT_ID) &&
  Boolean(process.env.GOOGLE_CLIENT_SECRET);

/**
 * A token version as a number, the one rule for every credential (the website
 * cookie and the app's Bearer token). A credential from before versions
 * existed carries none, which counts as version 0; anything that is not a
 * number becomes NaN, which never equals a stored version.
 */
export function asVersion(value: unknown): number {
  if (value === undefined || value === null) return 0;
  if (typeof value === "number") return value;
  if (typeof value === "string" && value.trim() !== "") return Number(value);
  return Number.NaN;
}

/**
 * Who a credential stands for right now. The credential proves who signed in
 * and under which token version; the database says what that person may do
 * now. A missing row, a version that differs from the row's (the password
 * changed since sign-in) or an account waiting to be deleted gives nobody;
 * role and doctor link come from the row. The website session callback and
 * getRequestUser both ask this, so a cookie and a Bearer token are judged by
 * the same rule.
 */
export async function userForCredential(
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

export const authOptions: NextAuthOptions = {
  session: { strategy: "jwt" },
  // next-auth sends its errors (a refused Google sign-in is AccessDenied) to the
  // login page too, which shows a plain message for the ones it knows.
  pages: { signIn: "/login", error: "/login" },
  providers: [
    CredentialsProvider({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) return null;
        const user = await store.getUserByEmail(credentials.email);
        if (!user?.passwordHash) return null;
        const ok = await bcrypt.compare(
          credentials.password,
          user.passwordHash
        );
        if (!ok) return null;
        // The right password while the account waits to be deleted keeps it;
        // an account the purge erased in the meantime is refused like an
        // unknown one.
        const kept = await keepAccountOnSignIn(user);
        if (!kept.ok) return null;
        return {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
          doctorId: user.doctorId ?? null,
          tokenVersion: user.tokenVersion ?? 0,
        };
      },
    }),
    ...(googleConfigured
      ? [
          GoogleProvider({
            clientId: process.env.GOOGLE_CLIENT_ID as string,
            clientSecret: process.env.GOOGLE_CLIENT_SECRET as string,
            allowDangerousEmailAccountLinking: true,
          }),
        ]
      : []),
  ],
  callbacks: {
    async signIn({ user, account, profile }) {
      if (account?.provider !== "google") return true;
      const email = user.email?.toLowerCase();
      if (!email) return false;
      // Only an email Google vouches for may sign in or be linked to a row, so
      // nobody can claim an address that is not theirs.
      if ((profile as { email_verified?: unknown } | undefined)?.email_verified !== true) {
        return false;
      }

      let existing = await store.getUserByEmail(email);
      if (!existing) {
        existing = await store.createUser({
          email,
          name: user.name || "Patient",
          passwordHash: null,
          role: "PATIENT",
          image: user.image ?? undefined,
        });
      } else {
        // Doctors and admins sign in with their password, never through Google.
        if (existing.role !== "PATIENT") return false;
        // A row with a password is never linked from Google: anyone could have
        // registered the address first, and linking would hand its owner's
        // Google login to the row someone else holds the password of. Only a
        // row Google made (no password) links. The login page explains the
        // refusal. Nothing is written before this check.
        if (existing.passwordHash) return "/login?error=UsePassword";
        // Signing in with Google while the account waits to be deleted keeps
        // it; one the purge erased in the meantime is refused.
        const kept = await keepAccountOnSignIn(existing);
        if (!kept.ok) return false;
        if (user.image && !existing.image) {
          await store.updateUser(existing.id, { image: user.image });
        }
      }

      user.id = existing.id;
      user.role = existing.role;
      user.doctorId = existing.doctorId ?? null;
      user.tokenVersion = existing.tokenVersion ?? 0;
      return true;
    },
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.role = user.role;
        token.doctorId = user.doctorId ?? null;
        // The version the sign-in happened under; getRequestUser refuses the
        // cookie once the row's version moves past it (a password change).
        token.tokenVersion = user.tokenVersion ?? 0;
      }

      // Refresh role/doctor link from DB when we have an email (Google + credentials)
      if (token.email && (!token.role || !token.id)) {
        const dbUser = await store.getUserByEmail(String(token.email));
        if (dbUser) {
          token.id = dbUser.id;
          token.role = dbUser.role;
          token.doctorId = dbUser.doctorId ?? null;
        }
      }
      return token;
    },
    async session({ session, token }) {
      // The cookie says who signed in; the row says whether that still counts
      // and what the person may do. No row, an old token version or an account
      // waiting for deletion gives an empty session, which next-auth reads as
      // signed out (getServerSession answers null, the browser sees no user).
      let user: Awaited<ReturnType<typeof userForCredential>> = null;
      if (token.id) {
        try {
          user = await userForCredential(token.id, token.tokenVersion);
        } catch (err) {
          // The database could not be read: this one response is empty, and
          // the cookie stays (an error thrown here would clear it and sign
          // the person out for good). Log an error code only, never the
          // message, which can carry patient data.
          const code = (err as { code?: unknown } | null)?.code;
          console.error(
            "session: the user could not be read",
            typeof code === "string" ? code : "unknown"
          );
          return {} as Session;
        }
      }
      if (!user) return {} as Session;
      if (session.user) {
        session.user.id = user.id;
        session.user.role = user.role;
        session.user.doctorId = user.doctorId ?? null;
        session.user.tokenVersion = token.tokenVersion;
      }
      return session;
    },
  },
};

export function isGoogleAuthEnabled() {
  return googleConfigured;
}
