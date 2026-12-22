// Real places to play that aren't on Catch Your Table yet (see listings/README.md), plus the
// filters that run on the device so search keeps working without internet.
import type { VenueCard, VenueDetail, VenueSearchResult } from "./types.js";

export interface Place {
  slug: string;
  id: string;
  name: string;
  kind: "venue" | "academy";
  sports: string[];
  address: string;
  area: string;
  pincode: string | null;
  lat: number;
  lng: number;
  phone: string | null;
  website: string | null;
  hours: string | null;
  source: "overture" | "osm";
  provider: string;
}

export interface CityPlaces {
  city: string;
  slug: string;
  state: string;
  updatedAt: string;
  listings: Place[];
}

export interface PlaceCity {
  slug: string;
  name: string;
  count: number;
  updatedAt: string;
}

const fold = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "");

/** Every word typed must appear in one of the fields. */
export function matchesText(q: string, fields: (string | null | undefined)[]): boolean {
  const words = fold(q).split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const hay = fold(fields.filter(Boolean).join(" "));
  return words.every((w) => hay.includes(w));
}

/** Places for a search, the ones with the most contact details first. */
export function filterPlaces(places: Place[], { sport, q }: { sport?: string | null; q?: string | null }): Place[] {
  const detail = (p: Place) => (p.sports.length ? 2 : 0) + (p.phone ? 2 : 0) + (p.address ? 1 : 0) + (p.website ? 1 : 0);
  return places
    .filter((p) => (!sport || p.sports.includes(sport)) && matchesText(q ?? "", [p.name, p.address, p.area, p.pincode]))
    .sort((a, b) => detail(b) - detail(a) || a.name.localeCompare(b.name));
}

export function venueCardFromDetail(v: VenueDetail): VenueCard {
  return {
    id: v.id,
    slug: v.slug,
    name: v.name,
    city: v.city,
    addressLine: v.addressLine,
    latitude: v.latitude,
    longitude: v.longitude,
    ratingAvg: v.ratingAvg,
    ratingCount: v.ratingCount,
    amenities: v.amenities,
    sports: v.sports,
    minPricePaise: v.minPricePaise,
    photo: v.photos[0] ? { url: v.photos[0].url, alt: v.photos[0].alt } : null,
    status: v.status,
    isSample: v.isSample,
  };
}

/** Runs a venue search over the saved copy when the server can't be reached. */
export function searchSavedVenues(saved: VenueDetail[], params: URLSearchParams): VenueSearchResult {
  const get = (k: string) => params.get(k)?.trim() ?? "";
  const amenities = get("amenities").split(",").filter(Boolean);
  const sport = get("sport");
  const min = get("minPrice") ? Number(get("minPrice")) * 100 : 0;
  const max = get("maxPrice") ? Number(get("maxPrice")) * 100 : Infinity;
  const cards = saved
    .map((v) => {
      const prices = v.courts.filter((c) => c.sport.slug === sport).map((c) => c.basePricePaise);
      return { ...venueCardFromDetail(v), ...(sport && prices.length ? { minPricePaise: Math.min(...prices) } : {}) };
    })
    .filter(
      (v) =>
        (!get("city") || v.city.toLowerCase() === get("city").toLowerCase()) &&
        (!sport || v.sports.some((s) => s.slug === sport)) &&
        amenities.every((a) => v.amenities.includes(a)) &&
        (v.minPricePaise ?? 0) >= min &&
        (v.minPricePaise ?? 0) <= max &&
        matchesText(get("q"), [v.name, v.addressLine]),
    );
  const price = (v: VenueCard) => v.minPricePaise ?? 0;
  const sort = get("sort");
  if (sort === "price_asc") cards.sort((a, b) => price(a) - price(b));
  else if (sort === "price_desc") cards.sort((a, b) => price(b) - price(a));
  else if (sort !== "newest") cards.sort((a, b) => b.ratingAvg - a.ratingAvg || b.ratingCount - a.ratingCount || a.name.localeCompare(b.name));
  const pageSize = Math.max(1, Number(get("pageSize")) || 12);
  const pages = Math.max(1, Math.ceil(cards.length / pageSize));
  const page = Math.min(pages, Math.max(1, Number(get("page")) || 1));
  return { venues: cards.slice((page - 1) * pageSize, page * pageSize), total: cards.length, page, pageSize, pages };
}
