import { useQuery } from "@tanstack/react-query";
import { api } from "./api";

export interface SportItem {
  id: string;
  slug: string;
  name: string;
}

// Shown until the live list loads, and when there's no internet.
const SPORTS: SportItem[] = [
  ["badminton", "Badminton"],
  ["basketball", "Basketball"],
  ["cricket", "Cricket"],
  ["football", "Football"],
  ["pickleball", "Pickleball"],
  ["swimming", "Swimming"],
  ["table-tennis", "Table Tennis"],
  ["tennis", "Tennis"],
].map(([slug, name]) => ({ id: slug!, slug: slug!, name: name! }));

export function useSports() {
  const query = useQuery({
    queryKey: ["public", "sports"],
    queryFn: () => api.get<{ sports: SportItem[] }>("/sports").then((r) => r.sports),
    staleTime: 60 * 60 * 1000,
  });
  return { ...query, data: query.data ?? SPORTS };
}
