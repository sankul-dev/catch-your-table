import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, useContext, type ReactNode } from "react";
import type { LoginInput, RegisterInput } from "../../shared/schemas";
import type { PublicUser } from "../../shared/types";
import { api } from "./api";

interface AuthState {
  user: PublicUser | null;
  loading: boolean;
  login: (input: LoginInput) => Promise<PublicUser>;
  register: (input: RegisterInput) => Promise<PublicUser>;
  googleLogin: (credential: string, role?: "PLAYER" | "OWNER") => Promise<PublicUser>;
  logout: () => Promise<void>;
  setUser: (user: PublicUser | null) => void;
}

const AuthContext = createContext<AuthState | null>(null);
const ME_KEY = ["auth", "me"] as const;

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const me = useQuery({
    queryKey: ME_KEY,
    queryFn: () => api.get<{ user: PublicUser | null }>("/auth/me").then((r) => r.user),
    staleTime: 5 * 60 * 1000,
  });
  const setUser = (user: PublicUser | null) => qc.setQueryData(ME_KEY, user);

  const loginM = useMutation({
    mutationFn: (input: LoginInput) => api.post<{ user: PublicUser }>("/auth/login", input).then((r) => r.user),
    onSuccess: setUser,
  });
  const registerM = useMutation({
    mutationFn: (input: RegisterInput) => api.post<{ user: PublicUser }>("/auth/register", input).then((r) => r.user),
    onSuccess: setUser,
  });
  const googleM = useMutation({
    mutationFn: (v: { credential: string; role?: "PLAYER" | "OWNER" }) =>
      api.post<{ user: PublicUser }>("/auth/google", v).then((r) => r.user),
    onSuccess: setUser,
  });

  const value: AuthState = {
    user: me.data ?? null,
    loading: me.isPending,
    login: loginM.mutateAsync,
    register: registerM.mutateAsync,
    googleLogin: (credential, role) => googleM.mutateAsync({ credential, role }),
    logout: async () => {
      await api.post("/auth/logout");
      setUser(null);
      qc.removeQueries({ predicate: (q) => q.queryKey[0] !== "auth" && q.queryKey[0] !== "public" });
    },
    setUser,
  };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
