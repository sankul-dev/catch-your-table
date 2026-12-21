import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type { CourtAvailability, VenueDetail, VenueSearchResult } from "../../shared/types";
import { api } from "./api";

export function useVenueSearch(params: URLSearchParams) {
  const qs = params.toString();
  return useQuery({
    queryKey: ["public", "venues", qs],
    queryFn: ({ signal }) => api.get<VenueSearchResult>(`/venues?${qs}`, signal),
    placeholderData: keepPreviousData,
  });
}

export function useCities() {
  return useQuery({
    queryKey: ["public", "cities"],
    queryFn: () => api.get<{ cities: { name: string; venues: number }[] }>("/venues/cities").then((r) => r.cities),
    staleTime: 10 * 60 * 1000,
  });
}

export function useVenue(slug: string) {
  return useQuery({
    queryKey: ["venue", slug],
    queryFn: () => api.get<{ venue: VenueDetail }>(`/venues/${encodeURIComponent(slug)}`).then((r) => r.venue),
  });
}

export function useAvailability(slug: string, date: string, enabled = true) {
  return useQuery({
    queryKey: ["availability", slug, date],
    queryFn: ({ signal }) => api.get<{ date: string; courts: CourtAvailability[] }>(`/venues/${encodeURIComponent(slug)}/availability?date=${date}`, signal).then((r) => r.courts),
    enabled,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
  });
}

export function todayIST(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
}

export function addDaysStr(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}
