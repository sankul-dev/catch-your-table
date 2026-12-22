import { List, Map as MapIcon, Search, SlidersHorizontal, X } from "lucide-react";
import { lazy, Suspense, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { EmptyState } from "@/components/ui";
import { VenueCard, VenueCardSkeleton } from "@/components/VenueCard";
import { errorMessage } from "@/lib/api";
import { useSports } from "@/lib/sports";
import { useTitle } from "@/lib/useTitle";
import { todayIST, useCities, useVenueSearch } from "@/lib/venues";
import { AMENITIES } from "../../../shared/schemas";
import { CITIES } from "../HomePage";
import { PlacesResults, usePlaceResults } from "../places/PlacesResults";

const VenuesMap = lazy(() => import("@/components/Map").then((m) => ({ default: m.VenuesMap })));

const SORTS = [
  { value: "recommended", label: "Recommended" },
  { value: "rating", label: "Top rated" },
  { value: "price_asc", label: "Price: low to high" },
  { value: "price_desc", label: "Price: high to low" },
  { value: "newest", label: "Newest" },
];

export default function VenueSearchPage() {
  const [params, setParams] = useSearchParams();
  const { data: sports } = useSports();
  const { data: cities } = useCities();
  const [hovered, setHovered] = useState<string | null>(null);
  const [mobileView, setMobileView] = useState<"list" | "map">("list");
  const [showFilters, setShowFilters] = useState(false);
  const [text, setText] = useState(params.get("q") ?? "");

  const city = params.get("city") ?? "";
  const sport = params.get("sport") ?? "";
  const date = params.get("date") ?? "";
  const sportName = sports?.find((s) => s.slug === sport)?.name;
  useTitle(`${sportName ? `${sportName} venues` : "Sports venues"}${city ? ` in ${city}` : ""}`);

  const search = useVenueSearch(params);
  const cityOptions = Array.from(new Set([...(cities?.map((c) => c.name) ?? []), ...CITIES])).sort();
  const selectedAmenities = (params.get("amenities") ?? "").split(",").filter(Boolean);

  // We don't know prices or amenities for places that aren't on the platform, so those filters hide them.
  const venueOnlyFilters = Boolean(params.get("minPrice") || params.get("maxPrice") || selectedAmenities.length);
  const places = usePlaceResults({ city, sport, q: params.get("q") ?? "", enabled: !venueOnlyFilters });

  const update = (patch: Record<string, string | null>, resetPage = true) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v === null || v === "") next.delete(k);
      else next.set(k, v);
    }
    if (resetPage) next.delete("page");
    setParams(next, { replace: true });
  };

  useEffect(() => {
    const t = setTimeout(() => {
      if ((params.get("q") ?? "") !== text.trim()) update({ q: text.trim() || null });
    }, 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  const activeFilterCount = [params.get("minPrice"), params.get("maxPrice"), selectedAmenities.length ? "x" : null].filter(Boolean).length;
  const data = search.data;
  const page = data?.page ?? 1;

  return (
    <div>
      <div className="sticky top-16 z-30 border-b border-slate-200 bg-white">
        <div className="container-page flex flex-wrap items-center gap-2 py-3">
          <label className="relative min-w-48 flex-1">
            <span className="sr-only">Search venues</span>
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Search by venue or area" className="input pl-9" />
          </label>
          <select aria-label="City" value={city} onChange={(e) => update({ city: e.target.value })} className="input w-auto">
            <option value="">All cities</option>
            {cityOptions.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <select aria-label="Sport" value={sport} onChange={(e) => update({ sport: e.target.value })} className="input w-auto">
            <option value="">All sports</option>
            {sports?.map((s) => (
              <option key={s.slug} value={s.slug}>
                {s.name}
              </option>
            ))}
          </select>
          <input aria-label="Date" type="date" min={todayIST()} value={date} onChange={(e) => update({ date: e.target.value }, false)} className="input w-auto" />
          <button type="button" onClick={() => setShowFilters((s) => !s)} className="btn-secondary" aria-expanded={showFilters}>
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" /> Filters
            {activeFilterCount > 0 && <span className="rounded-full bg-brand-700 px-1.5 text-xs text-white">{activeFilterCount}</span>}
          </button>
        </div>
        {showFilters && (
          <div className="container-page grid gap-4 border-t border-slate-100 py-4 md:grid-cols-[auto_1fr_auto]">
            <fieldset>
              <legend className="label">Price per slot (₹)</legend>
              <div className="flex items-center gap-2">
                <input aria-label="Minimum price" type="number" min={0} step={50} placeholder="Min" defaultValue={params.get("minPrice") ?? ""} onBlur={(e) => update({ minPrice: e.target.value })} className="input w-28" />
                <span className="text-slate-400">to</span>
                <input aria-label="Maximum price" type="number" min={0} step={50} placeholder="Max" defaultValue={params.get("maxPrice") ?? ""} onBlur={(e) => update({ maxPrice: e.target.value })} className="input w-28" />
              </div>
            </fieldset>
            <fieldset>
              <legend className="label">Amenities</legend>
              <div className="flex flex-wrap gap-2">
                {AMENITIES.map((a) => {
                  const on = selectedAmenities.includes(a);
                  return (
                    <button
                      key={a}
                      type="button"
                      aria-pressed={on}
                      onClick={() => update({ amenities: (on ? selectedAmenities.filter((x) => x !== a) : [...selectedAmenities, a]).join(",") })}
                      className={`rounded-full border px-3 py-1 text-xs font-medium transition ${on ? "border-brand-700 bg-brand-700 text-white" : "border-slate-300 text-slate-700 hover:border-slate-400"}`}
                    >
                      {a}
                    </button>
                  );
                })}
              </div>
            </fieldset>
            <div className="flex items-end">
              <button type="button" className="btn-ghost text-sm" onClick={() => update({ minPrice: null, maxPrice: null, amenities: null })}>
                <X className="h-4 w-4" aria-hidden="true" /> Clear filters
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="container-page grid gap-6 py-6 lg:grid-cols-[1fr_420px] xl:grid-cols-[1fr_480px]">
        <section aria-labelledby="results-h" className={mobileView === "map" ? "hidden lg:block" : ""}>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h1 id="results-h" className="text-xl font-extrabold text-slate-900">
              {data?.total === 0 ? "No venues to book" : data ? `${data.total} ${data.total === 1 ? "venue" : "venues"} to book` : "Venues to book"}
              {sportName ? ` for ${sportName}` : ""}
              {city ? ` in ${city}` : ""}
            </h1>
            <label className="flex items-center gap-2 text-sm text-slate-600">
              Sort by
              <select value={params.get("sort") ?? "recommended"} onChange={(e) => update({ sort: e.target.value === "recommended" ? null : e.target.value })} className="input w-auto py-1.5">
                {SORTS.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {search.isError ? (
            <EmptyState title="Couldn't load venues">{errorMessage(search.error)}</EmptyState>
          ) : !data ? (
            <div className="grid gap-5 sm:grid-cols-2">{Array.from({ length: 6 }, (_, i) => <VenueCardSkeleton key={i} />)}</div>
          ) : data.venues.length === 0 && places.total > 0 ? (
            <p className="text-sm text-slate-600">Nobody takes bookings here for this search yet, but you can play at the places below.</p>
          ) : data.venues.length === 0 ? (
            <EmptyState
              icon={<Search className="h-6 w-6" />}
              title="No bookable venues match your search"
              action={
                <button type="button" className="btn-secondary" onClick={() => setParams(new URLSearchParams(), { replace: true })}>
                  Clear all filters
                </button>
              }
            >
              Try another city or sport, or remove some filters.
            </EmptyState>
          ) : (
            <>
              <div className={`grid gap-5 sm:grid-cols-2 ${search.isPlaceholderData ? "opacity-60" : ""}`}>
                {data.venues.map((v) => (
                  <VenueCard key={v.id} venue={v} date={date || undefined} highlighted={hovered === v.id} onHover={setHovered} />
                ))}
              </div>
              {data.pages > 1 && (
                <nav className="mt-8 flex items-center justify-center gap-2" aria-label="Pagination">
                  <button type="button" className="btn-secondary" disabled={page <= 1} onClick={() => update({ page: String(page - 1) }, false)}>
                    Previous
                  </button>
                  <span className="px-3 text-sm text-slate-600">
                    Page {page} of {data.pages}
                  </span>
                  <button type="button" className="btn-secondary" disabled={page >= data.pages} onClick={() => update({ page: String(page + 1) }, false)}>
                    Next
                  </button>
                </nav>
              )}
            </>
          )}

          {!venueOnlyFilters && page === (data?.pages ?? 1) && (
            <PlacesResults results={places} label={`${sportName ? ` ${sportName.toLowerCase()}` : ""}${city ? ` in ${city}` : ""}`} hovered={hovered} onHover={setHovered} />
          )}
        </section>

        <aside className={`${mobileView === "list" ? "hidden" : "block"} lg:block`} aria-label="Map of venues">
          <div className="sticky top-36 h-[calc(100vh-10rem)] overflow-hidden rounded-2xl border border-slate-200">
            <Suspense fallback={<div className="h-full animate-pulse bg-slate-100" />}>
              <VenuesMap venues={data?.venues ?? []} places={places.visible} activeId={hovered} date={date || undefined} />
            </Suspense>
          </div>
        </aside>
      </div>

      <button
        type="button"
        onClick={() => setMobileView((v) => (v === "list" ? "map" : "list"))}
        className="btn fixed bottom-5 left-1/2 z-30 -translate-x-1/2 bg-slate-900 text-white shadow-lg lg:hidden"
      >
        {mobileView === "list" ? (
          <>
            <MapIcon className="h-4 w-4" aria-hidden="true" /> Map
          </>
        ) : (
          <>
            <List className="h-4 w-4" aria-hidden="true" /> List
          </>
        )}
      </button>
    </div>
  );
}
