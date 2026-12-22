import { useEffect, useMemo, useState } from "react";
import { EmptyState } from "@/components/ui";
import { PlaceCard, PlacesCredit } from "@/components/PlaceCard";
import { useOnline, usePlaceCities, usePlaces } from "@/lib/offline";
import { filterPlaces, type Place } from "../../../shared/places";

const PAGE = 12;

/** Places matching the search, plus the ones currently on screen (for the map). */
export function usePlaceResults({ city, sport, q, enabled }: { city: string; sport: string; q: string; enabled: boolean }) {
  const { data: cities, isPending: citiesPending, isError: citiesError } = usePlaceCities();
  const wanted = useMemo(() => (enabled ? (cities ?? []).filter((c) => !city || c.name.toLowerCase() === city.toLowerCase()) : []), [cities, city, enabled]);
  const places = usePlaces(wanted.map((c) => c.slug));
  const [shown, setShown] = useState(PAGE);
  useEffect(() => setShown(PAGE), [city, sport, q]);
  const results = useMemo(() => {
    const bySlug = new Map<Place, string>();
    for (const c of places.cities) for (const p of c.listings) bySlug.set(p, c.slug);
    return filterPlaces([...bySlug.keys()], { sport, q }).map((place) => ({ place, city: bySlug.get(place)! }));
  }, [places.cities, sport, q]);
  return {
    covered: citiesPending || citiesError || wanted.length > 0,
    pending: citiesPending || places.isPending,
    failed: citiesError || places.isError,
    updatedAt: places.cities.map((c) => c.updatedAt).sort()[0],
    total: results.length,
    visible: useMemo(() => results.slice(0, shown), [results, shown]),
    showMore: () => setShown((n) => n + PAGE * 2),
  };
}

export function PlacesResults({ results, label, hovered, onHover }: { results: ReturnType<typeof usePlaceResults>; label: string; hovered: string | null; onHover: (id: string | null) => void }) {
  const online = useOnline();
  if (!results.covered) return null;
  return (
    <section aria-labelledby="places-h" className="mt-12">
      <h2 id="places-h" className="text-xl font-extrabold text-slate-900">
        {results.pending ? "More places to play" : `${results.total} more ${results.total === 1 ? "place" : "places"} to play`}
        {label}
      </h2>
      <p className="mt-1 text-sm text-slate-600">Real venues that don't take bookings on Catch Your Table yet. Call them or get directions.</p>
      {results.pending ? (
        <div className="mt-4 grid gap-4 sm:grid-cols-2" aria-hidden="true">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="card h-36 animate-pulse bg-slate-100" />
          ))}
        </div>
      ) : results.failed ? (
        <div className="mt-4">
          <EmptyState title="Couldn't load these places">{online ? "Please try again in a moment." : "Open this page once with internet and they'll be saved for next time."}</EmptyState>
        </div>
      ) : (
        <>
          {results.total > 0 && (
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {results.visible.map(({ place, city }) => (
                <PlaceCard key={place.id} place={place} city={city} highlighted={hovered === place.id} onHover={onHover} />
              ))}
            </div>
          )}
          {results.visible.length < results.total && (
            <div className="mt-6 text-center">
              <button type="button" className="btn-secondary" onClick={results.showMore}>
                Show more places
              </button>
            </div>
          )}
          <div className="mt-6">
            <PlacesCredit updatedAt={results.updatedAt} />
          </div>
        </>
      )}
    </section>
  );
}
