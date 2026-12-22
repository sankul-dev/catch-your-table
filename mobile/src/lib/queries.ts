import { useQuery } from "@tanstack/react-query";
import { api } from "./api";
import type { SportRef } from "./types";

// Used until the live list loads, and without internet.
const SPORTS: SportRef[] = [
  { slug: "badminton", name: "Badminton" },
  { slug: "basketball", name: "Basketball" },
  { slug: "cricket", name: "Cricket" },
  { slug: "football", name: "Football" },
  { slug: "pickleball", name: "Pickleball" },
  { slug: "swimming", name: "Swimming" },
  { slug: "table-tennis", name: "Table Tennis" },
  { slug: "tennis", name: "Tennis" },
];

export function useSports() {
  const query = useQuery({ queryKey: ["sports"], queryFn: () => api.get<{ sports: SportRef[] }>("/sports"), staleTime: 10 * 60_000, select: (d) => d.sports });
  return { ...query, data: query.data ?? SPORTS };
}

export function useCities() {
  return useQuery({
    queryKey: ["cities"],
    queryFn: () => api.get<{ cities: { name: string; venues: number }[] }>("/venues/cities"),
    staleTime: 10 * 60_000,
    select: (d) => d.cities,
  });
}
