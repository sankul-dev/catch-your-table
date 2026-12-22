import { keepPreviousData, type QueryClient, useQuery, useQueryClient } from "@tanstack/react-query";
import { searchSavedVenues } from "../../shared/places";
import type { CourtAvailability, VenueDetail, VenueSearchResult } from "../../shared/types";
import { api, ApiError } from "./api";
import { SAVED_VENUES_KEY } from "./offline";

/** Uses the copy saved on this device when the server can't be reached. */
async function orSaved<T>(qc: QueryClient, live: Promise<T>, fromSaved: (saved: VenueDetail[]) => T | undefined): Promise<T> {
  try {
    return await live;
  } catch (err) {
    const saved = err instanceof ApiError && err.status === 0 ? qc.getQueryData<VenueDetail[]>(SAVED_VENUES_KEY) : undefined;
    const value = saved && fromSaved(saved);
    if (value === undefined) throw err;
    return value;
  }
}

export function useVenueSearch(params: URLSearchParams) {
  const qc = useQueryClient();
  const qs = params.toString();
  return useQuery({
    queryKey: ["public", "venues", qs],
    queryFn: ({ signal }) => orSaved(qc, api.get<VenueSearchResult>(`/venues?${qs}`, signal), (saved) => searchSavedVenues(saved, params)),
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
  const qc = useQueryClient();
  return useQuery({
    queryKey: ["venue", slug],
    queryFn: () =>
      orSaved(
        qc,
        api.get<{ venue: VenueDetail }>(`/venues/${encodeURIComponent(slug)}`).then((r) => r.venue),
        (saved) => saved.find((v) => v.slug === slug),
      ),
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
