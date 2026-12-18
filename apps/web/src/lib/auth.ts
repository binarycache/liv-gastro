import type { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import GoogleProvider from "next-auth/providers/google";
import bcrypt from "bcryptjs";
import { store } from "./store";
import { accountState, restoreAccountIfPending } from "./account-deletion";

const googleConfigured =
  Boolean(process.env.GOOGLE_CLIENT_ID) &&
  Boolean(process.env.GOOGLE_CLIENT_SECRET);

export const authOptions: NextAuthOptions = {
  session: { strategy: "jwt" },
  pages: { signIn: "/login" },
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
        // The right password while the account waits to be deleted keeps it.
        if (accountState(user) === "pending") {
          await restoreAccountIfPending(user.id);
        }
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
    async signIn({ user, account }) {
      if (account?.provider !== "google") return true;
      const email = user.email?.toLowerCase();
      if (!email) return false;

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
        if (user.image && !existing.image) {
          await store.updateUser(existing.id, { image: user.image });
        }
        // Signing in with Google while the account waits to be deleted keeps it.
        if (accountState(existing) === "pending") {
          await restoreAccountIfPending(existing.id);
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
      if (session.user) {
        session.user.id = token.id;
        session.user.role = token.role;
        session.user.doctorId = token.doctorId ?? null;
        session.user.tokenVersion = token.tokenVersion;
      }
      return session;
    },
  },
};

export function isGoogleAuthEnabled() {
  return googleConfigured;
}
