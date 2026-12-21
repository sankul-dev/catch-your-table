import { useQuery } from "@tanstack/react-query";
import type { CoachCard, CoachDetail, CoachRequestView, GameCard, GameDetail } from "../../shared/types";
import { api } from "./api";

export function useGames(params: URLSearchParams) {
  const qs = new URLSearchParams();
  for (const k of ["city", "sport", "skill", "page"]) {
    const v = params.get(k);
    if (v) qs.set(k, v);
  }
  return useQuery({
    queryKey: ["games", qs.toString()],
    queryFn: () => api.get<{ games: GameCard[]; total: number; page: number; pages: number }>(`/games?${qs}`),
    placeholderData: (prev) => prev,
  });
}

export function useGame(id: string) {
  return useQuery({ queryKey: ["game", id], queryFn: () => api.get<{ game: GameDetail }>(`/games/${id}`).then((r) => r.game) });
}

export function useMyGames(enabled: boolean) {
  return useQuery({ queryKey: ["games", "mine"], enabled, queryFn: () => api.get<{ games: (GameCard & { isHost: boolean })[] }>("/games/mine").then((r) => r.games) });
}

export function useCoaches(params: URLSearchParams) {
  const qs = new URLSearchParams();
  for (const k of ["city", "sport", "page"]) {
    const v = params.get(k);
    if (v) qs.set(k, v);
  }
  return useQuery({
    queryKey: ["coaches", qs.toString()],
    queryFn: () => api.get<{ coaches: CoachCard[]; total: number; page: number; pages: number }>(`/coaches?${qs}`),
    placeholderData: (prev) => prev,
  });
}

export function useCoach(slug: string) {
  return useQuery({ queryKey: ["coach", slug], queryFn: () => api.get<{ coach: CoachDetail; approved: boolean }>(`/coaches/${slug}`) });
}

export interface MyCoachProfile {
  slug: string;
  headline: string;
  bio: string;
  sports: string[];
  city: string;
  hourlyRatePaise: number;
  experienceYears: number;
  certifications: string[];
  photoUrl: string | null;
  approved: boolean;
}

export function useMyCoachProfile(enabled: boolean) {
  return useQuery({ queryKey: ["coach", "me"], enabled, queryFn: () => api.get<{ profile: MyCoachProfile | null }>("/coaches/me/profile").then((r) => r.profile) });
}

export function useCoachInbox(enabled: boolean) {
  return useQuery({ queryKey: ["coach", "inbox"], enabled, queryFn: () => api.get<{ requests: CoachRequestView[] }>("/coaches/me/requests").then((r) => r.requests) });
}

export function useSentRequests(enabled: boolean) {
  return useQuery({ queryKey: ["coach", "sent"], enabled, queryFn: () => api.get<{ requests: CoachRequestView[] }>("/coaches/me/sent").then((r) => r.requests) });
}

export const REQUEST_STATUS: Record<CoachRequestView["status"], { label: string; className: string }> = {
  PENDING: { label: "Waiting for reply", className: "bg-amber-100 text-amber-800" },
  ACCEPTED: { label: "Accepted", className: "bg-emerald-100 text-emerald-800" },
  DECLINED: { label: "Declined", className: "bg-slate-100 text-slate-700" },
  CANCELLED: { label: "Withdrawn", className: "bg-slate-100 text-slate-700" },
};
