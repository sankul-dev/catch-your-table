// Keeps a copy of public data on the device so the site still opens and searches without internet.
import { createAsyncStoragePersister } from "@tanstack/query-async-storage-persister";
import { defaultShouldDehydrateQuery, onlineManager, QueryClient, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import type { PersistQueryClientOptions } from "@tanstack/react-query-persist-client";
import { createStore, del, get, set } from "idb-keyval";
import { useEffect, useSyncExternalStore } from "react";
import type { CityPlaces, PlaceCity } from "../../shared/places";
import type { VenueDetail } from "../../shared/types";
import { api, ApiError } from "./api";

const SAVED = "saved";
export const SAVED_VENUES_KEY = [SAVED, "venues"] as const;
const REFRESH_MS = 15 * 60 * 1000;

export function createQueryClient() {
  // The library assumes it's online until an event says otherwise, which is wrong when the page opens offline.
  onlineManager.setOnline(navigator.onLine);
  const client = new QueryClient({
    defaultOptions: {
      queries: {
        // Try the network even if the browser says it's offline, and fail fast instead of waiting forever.
        networkMode: "offlineFirst",
        refetchOnWindowFocus: false,
        retry: (count, err) => !(err instanceof ApiError && ((err.status >= 400 && err.status < 500) || (err.status === 0 && !onlineManager.isOnline()))) && count < 2,
      },
      mutations: { networkMode: "always" },
    },
  });
  client.setQueryDefaults([SAVED], { gcTime: Infinity, staleTime: REFRESH_MS, refetchInterval: REFRESH_MS, refetchOnWindowFocus: true, refetchOnReconnect: "always" });
  return client;
}

/** Only shared, public data is written to the device. Nothing about the signed-in person is. */
export function persistOptions(): Omit<PersistQueryClientOptions, "queryClient"> {
  const store = typeof indexedDB === "undefined" ? undefined : createStore("cyt-offline", "data");
  return {
    persister: createAsyncStoragePersister({
      storage: store && {
        getItem: async (k) => (await get<string>(k, store).catch(() => undefined)) ?? null,
        setItem: (k, v) => set(k, v, store).catch(() => undefined),
        removeItem: (k) => del(k, store).catch(() => undefined),
      },
      key: "public-data",
      throttleTime: 2000,
    }),
    maxAge: Infinity,
    buster: "1",
    dehydrateOptions: {
      shouldDehydrateQuery: (q) => q.queryKey[0] === SAVED && defaultShouldDehydrateQuery(q),
      shouldDehydrateMutation: () => false,
    },
  };
}

export function useOnline(): boolean {
  return useSyncExternalStore((cb) => onlineManager.subscribe(cb), () => onlineManager.isOnline(), () => true);
}

export function useSavedVenues() {
  return useQuery({ queryKey: SAVED_VENUES_KEY, queryFn: () => api.get<{ venues: VenueDetail[] }>("/venues/offline-copy").then((r) => r.venues) });
}

export function usePlaceCities() {
  return useQuery({ queryKey: [SAVED, "place-cities"], queryFn: () => api.get<{ cities: PlaceCity[] }>("/places").then((r) => r.cities) });
}

const placesKey = (slug: string) => [SAVED, "places", slug];
const placesQuery = (slug: string) => ({
  queryKey: placesKey(slug),
  queryFn: () => api.get<CityPlaces>(`/places/${slug}`),
  // These are big, so they're only fetched again when the small city list says there's a newer copy (useNewerPlaces).
  staleTime: Infinity,
  refetchInterval: false as const,
  refetchOnReconnect: (q: { state: { data?: unknown } }) => q.state.data === undefined,
});

function useNewerPlaces() {
  const qc = useQueryClient();
  const { data: cities, dataUpdatedAt } = usePlaceCities();
  useEffect(() => {
    for (const c of cities ?? []) {
      const saved = qc.getQueryData<CityPlaces>(placesKey(c.slug));
      if (saved && saved.updatedAt < c.updatedAt) void qc.refetchQueries({ queryKey: placesKey(c.slug) });
    }
  }, [qc, cities, dataUpdatedAt]);
}

/** Places for the given cities, refreshed in the background while the page is open. */
export function usePlaces(slugs: string[]) {
  return useQueries({
    queries: slugs.map(placesQuery),
    combine: (results) => ({
      cities: results.flatMap((r) => (r.data ? [r.data] : [])),
      isPending: results.some((r) => r.isPending),
      isError: results.length > 0 && results.every((r) => r.isError && !r.data),
      isFetching: results.some((r) => r.isFetching),
      refetch: () => results.forEach((r) => void r.refetch()),
    }),
  });
}

/** Saves venues and places as soon as any page opens, not just the ones that were looked at. */
export function KeepOfflineCopy() {
  useSavedVenues();
  const { data: cities } = usePlaceCities();
  usePlaces((cities ?? []).map((c) => c.slug));
  useNewerPlaces();
  return null;
}
