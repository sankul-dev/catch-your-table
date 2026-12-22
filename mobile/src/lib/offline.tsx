// Keeps public venue data on the phone. The app ships with a copy, so it works before the first connection too.
import { createAsyncStoragePersister } from "@tanstack/query-async-storage-persister";
import { defaultShouldDehydrateQuery, focusManager, onlineManager, QueryClient, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import type { PersistQueryClientOptions } from "@tanstack/react-query-persist-client";
import * as Network from "expo-network";
import { useEffect, useState, useSyncExternalStore } from "react";
import { AppState } from "react-native";
import { api, ApiError } from "./api";
import { bundledCities, bundledPlaces, bundledVenues } from "./bundledListings";
import type { CityPlaces, PlaceCity } from "./places";
import { publicStore } from "./storage";
import type { VenueDetail } from "./types";

const SAVED = "saved";
const VENUES_KEY = [SAVED, "venues"] as const;
const REFRESH_MS = 15 * 60_000;

export function createQueryClient() {
  const client = new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        networkMode: "offlineFirst",
        retry: (count, err) => count < 2 && (err as { status?: number }).status === 0 && onlineManager.isOnline(),
      },
      mutations: { networkMode: "always" },
    },
  });
  client.setQueryDefaults([SAVED], { gcTime: Infinity, staleTime: REFRESH_MS, refetchInterval: REFRESH_MS, refetchOnReconnect: "always" });
  return client;
}

/** Only shared, public data is saved. Bookings and account details are not. */
export const persistOptions: Omit<PersistQueryClientOptions, "queryClient"> = {
  persister: createAsyncStoragePersister({ storage: publicStore, key: "cyt-public-data", throttleTime: 2000 }),
  maxAge: Infinity,
  buster: "1",
  dehydrateOptions: {
    // Data that was never refreshed (time 0) is still the copy inside the app, so saving it again would only slow things down.
    shouldDehydrateQuery: (q) => q.queryKey[0] === SAVED && q.state.dataUpdatedAt > 0 && defaultShouldDehydrateQuery(q),
    shouldDehydrateMutation: () => false,
  },
};

/** Tells the app when internet comes and goes, and when it returns to the screen, so lists refresh. */
export function watchConnection() {
  const update = (s: Network.NetworkState) => onlineManager.setOnline(s.isConnected !== false && s.isInternetReachable !== false);
  void Network.getNetworkStateAsync().then(update).catch(() => undefined);
  const network = Network.addNetworkStateListener(update);
  const app = AppState.addEventListener("change", (state) => focusManager.setFocused(state === "active"));
  return () => {
    network.remove();
    app.remove();
  };
}

export function useOnline(): boolean {
  return useSyncExternalStore((cb) => onlineManager.subscribe(cb), () => onlineManager.isOnline(), () => true);
}

const savedVenuesQuery = {
  queryKey: VENUES_KEY,
  queryFn: () => api.get<{ venues: VenueDetail[] }>("/venues/offline-copy").then((r) => r.venues),
  initialData: bundledVenues,
  initialDataUpdatedAt: 0,
};

export const savedVenues = (qc: QueryClient) => qc.getQueryData<VenueDetail[]>(VENUES_KEY) ?? bundledVenues;

/** Uses the copy on this phone when the server can't be reached. */
export async function orSaved<T>(qc: QueryClient, live: Promise<T>, fromSaved: (saved: VenueDetail[]) => T | undefined): Promise<T> {
  try {
    return await live;
  } catch (err) {
    if (!(err instanceof ApiError) || err.status !== 0) throw err;
    const value = fromSaved(savedVenues(qc));
    if (value === undefined) throw err;
    return value;
  }
}

export function usePlaceCities() {
  return useQuery({
    queryKey: [SAVED, "place-cities"],
    queryFn: () => api.get<{ cities: PlaceCity[] }>("/places").then((r) => r.cities),
    initialData: bundledCities,
    initialDataUpdatedAt: 0,
  });
}

const placesKey = (slug: string) => [SAVED, "places", slug];

function useNewerPlaces() {
  const qc = useQueryClient();
  const { data: cities, dataUpdatedAt } = usePlaceCities();
  useEffect(() => {
    for (const c of cities) {
      const saved = qc.getQueryData<CityPlaces>(placesKey(c.slug));
      if (saved && saved.updatedAt < c.updatedAt) void qc.refetchQueries({ queryKey: placesKey(c.slug) });
    }
  }, [qc, cities, dataUpdatedAt]);
}

export function usePlaces(slugs: string[]) {
  return useQueries({
    queries: slugs.map((slug) => ({
      queryKey: placesKey(slug),
      queryFn: () => api.get<CityPlaces>(`/places/${slug}`),
      // Big files: fetched again only when the small city list says there's a newer copy (useNewerPlaces).
      staleTime: Infinity,
      refetchInterval: false as const,
      refetchOnReconnect: (q: { state: { data?: unknown } }) => q.state.data === undefined,
      initialData: () => bundledPlaces(slug),
      initialDataUpdatedAt: 0,
    })),
    combine: (results) => ({
      cities: results.flatMap((r) => (r.data ? [r.data] : [])),
      isPending: results.some((r) => r.isPending),
      refetch: () => results.forEach((r) => void r.refetch()),
    }),
  });
}

/** False while the first screen is being drawn, so heavy work can wait for it. */
export function useAfterOpening(ms: number) {
  const [done, setDone] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setDone(true), ms);
    return () => clearTimeout(t);
  }, [ms]);
  return done;
}

export function KeepOfflineCopy() {
  return useAfterOpening(3000) ? <RefreshSavedCopy /> : null;
}

function RefreshSavedCopy() {
  useQuery(savedVenuesQuery);
  const { data: cities } = usePlaceCities();
  usePlaces(cities.map((c) => c.slug));
  useNewerPlaces();
  return null;
}
