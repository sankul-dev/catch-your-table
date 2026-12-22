import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api, setSessionToken, setUnauthorizedHandler } from "./api";
import { forgetGoogleAccount } from "./google";
import { tokenStore } from "./storage";
import type { PublicUser } from "./types";

const TOKEN_KEY = "cyt_session";

interface AuthState {
  user: PublicUser | null;
  ready: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  googleSignIn: (credential: string) => Promise<void>;
  signOut: () => Promise<void>;
  setUser: (u: PublicUser) => void;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [user, setUser] = useState<PublicUser | null>(null);
  const [ready, setReady] = useState(false);

  const clear = useCallback(async () => {
    setSessionToken(null);
    setUser(null);
    await tokenStore.remove(TOKEN_KEY).catch(() => undefined);
    qc.removeQueries({ queryKey: ["bookings"] });
    qc.removeQueries({ queryKey: ["booking"] });
    qc.removeQueries({ queryKey: ["coach-requests"] });
  }, [qc]);

  useEffect(() => {
    setUnauthorizedHandler(() => void clear());
    (async () => {
      try {
        const token = await tokenStore.get(TOKEN_KEY);
        if (token) {
          setSessionToken(token);
          const me = await api.get<{ user: PublicUser | null }>("/auth/me");
          if (me.user) setUser(me.user);
          else await clear();
        }
      } catch {
        // Offline at start-up: keep the token and try again on the next request.
      } finally {
        setReady(true);
      }
    })();
    return () => setUnauthorizedHandler(null);
  }, [clear]);

  const accept = useCallback(async (res: { user: PublicUser; token?: string }) => {
    if (res.token) {
      setSessionToken(res.token);
      await tokenStore.set(TOKEN_KEY, res.token);
    }
    setUser(res.user);
  }, []);

  const value = useMemo<AuthState>(
    () => ({
      user,
      ready,
      signIn: async (email, password) => accept(await api.post("/auth/login", { email, password })),
      register: async (name, email, password) => accept(await api.post("/auth/register", { name, email, password, role: "PLAYER" })),
      googleSignIn: async (credential) => accept(await api.post("/auth/google", { credential })),
      signOut: async () => {
        await api.post("/auth/logout").catch(() => undefined);
        await clear();
        void forgetGoogleAccount();
      },
      setUser,
    }),
    [user, ready, accept, clear],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
