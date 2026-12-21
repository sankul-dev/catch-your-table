import { useQuery } from "@tanstack/react-query";
import { api } from "./api";
import type { SportRef } from "./types";

export function useSports() {
  return useQuery({ queryKey: ["sports"], queryFn: () => api.get<{ sports: SportRef[] }>("/sports"), staleTime: 10 * 60_000, select: (d) => d.sports });
}

export function useCities() {
  return useQuery({
    queryKey: ["cities"],
    queryFn: () => api.get<{ cities: { name: string; venues: number }[] }>("/venues/cities"),
    staleTime: 10 * 60_000,
    select: (d) => d.cities,
  });
}
