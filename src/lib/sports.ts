import { useQuery } from "@tanstack/react-query";
import { api } from "./api";

export interface SportItem {
  id: string;
  slug: string;
  name: string;
}

export function useSports() {
  return useQuery({
    queryKey: ["public", "sports"],
    queryFn: () => api.get<{ sports: SportItem[] }>("/sports").then((r) => r.sports),
    staleTime: 60 * 60 * 1000,
  });
}
