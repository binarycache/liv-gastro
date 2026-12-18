import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import * as SecureStore from "expo-secure-store";
import { ApiError, api, MobileUser } from "./api";

/**
 * A one-time message the app shows after the account changed: where a delete
 * request left it, or that a sign-in kept an account that waited to be deleted.
 */
export type AccountNotice = { kind: "deleted"; dueAt: string } | { kind: "restored" };

type AuthState = {
  user: MobileUser | null;
  token: string | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<MobileUser>;
  register: (input: {
    name: string;
    email: string;
    password: string;
    phone?: string;
  }) => Promise<MobileUser>;
  logout: () => Promise<void>;
  /** Ask to delete the signed-in patient's account, then sign out on this phone. */
  deleteAccount: (password: string) => Promise<void>;
  /** The message to show once, or null. */
  notice: AccountNotice | null;
  clearNotice: () => void;
  /** Keep a fresh token after the server ended the old ones (a password change). */
  replaceToken: (token: string) => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);
const TOKEN_KEY = "livgastro_token";
const USER_KEY = "livgastro_user";

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<MobileUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<AccountNotice | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const [t, u] = await Promise.all([
          SecureStore.getItemAsync(TOKEN_KEY),
          SecureStore.getItemAsync(USER_KEY),
        ]);
        if (t && u) {
          setToken(t);
          setUser(JSON.parse(u));
        }
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  // The role decides which screens a person sees, so it is read from the server
  // (GET /api/me) once the stored sign-in is loaded: a changed role or a token the
  // server no longer accepts is picked up here, not trusted from the phone.
  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    api
      .me(token)
      .then(async (me) => {
        if (cancelled) return;
        const fresh: MobileUser = {
          id: me.id,
          email: me.email,
          name: me.name,
          role: me.role,
          doctorId: me.doctorId ?? null,
        };
        setUser(fresh);
        await SecureStore.setItemAsync(USER_KEY, JSON.stringify(fresh));
      })
      .catch(async (e) => {
        // Only a refusal ends the sign-in; a missing connection keeps what is stored.
        if (cancelled || !(e instanceof ApiError) || e.status !== 401) return;
        setToken(null);
        setUser(null);
        await SecureStore.deleteItemAsync(TOKEN_KEY);
        await SecureStore.deleteItemAsync(USER_KEY);
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  async function persist(nextToken: string, nextUser: MobileUser) {
    setToken(nextToken);
    setUser(nextUser);
    await SecureStore.setItemAsync(TOKEN_KEY, nextToken);
    await SecureStore.setItemAsync(USER_KEY, JSON.stringify(nextUser));
  }

  async function clearSignIn() {
    setToken(null);
    setUser(null);
    await SecureStore.deleteItemAsync(TOKEN_KEY);
    await SecureStore.deleteItemAsync(USER_KEY);
  }

  const value = useMemo<AuthState>(
    () => ({
      user,
      token,
      loading,
      notice,
      clearNotice: () => setNotice(null),
      login: async (email, password) => {
        const res = await api.login(email, password);
        await persist(res.token, res.user);
        if (res.restored) setNotice({ kind: "restored" });
        return res.user;
      },
      register: async (input) => {
        const res = await api.register(input);
        await persist(res.token, res.user);
        if (res.restored) setNotice({ kind: "restored" });
        return res.user;
      },
      replaceToken: async (nextToken) => {
        setToken(nextToken);
        await SecureStore.setItemAsync(TOKEN_KEY, nextToken);
      },
      logout: clearSignIn,
      deleteAccount: async (password) => {
        if (!token) throw new ApiError("Sign in to delete your account.", 401);
        const res = await api.deleteAccount(token, password);
        // The server has ended every sign-in, this phone's included: forget the
        // token and leave the date for the notice the start screen shows.
        setNotice({ kind: "deleted", dueAt: res.deletionDueAt });
        await clearSignIn();
      },
    }),
    [user, token, loading, notice]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
