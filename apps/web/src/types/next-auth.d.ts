import { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface User {
    role?: string;
    doctorId?: string | null;
    tokenVersion?: number;
  }
  interface Session {
    user: {
      id?: string;
      role?: string;
      doctorId?: string | null;
      tokenVersion?: number;
    } & DefaultSession["user"];
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id?: string;
    role?: string;
    doctorId?: string | null;
    tokenVersion?: number;
  }
}
