import { MapPin, Phone } from "lucide-react";
import { Link } from "react-router-dom";
import type { Place } from "../../shared/places";
import { useSports } from "@/lib/sports";

export const placePath = (city: string, p: Place) => `/places/${city}/${p.slug}`;
export const googleMapsUrl = (p: Place) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([p.name, p.address, p.area].filter(Boolean).join(", "))}`;
export const placeAddress = (p: Place) => [p.address, p.area, p.pincode].filter(Boolean).join(", ");

export function PlaceSports({ place }: { place: Place }) {
  const { data: sports } = useSports();
  const names = place.sports.map((s) => sports?.find((x) => x.slug === s)?.name ?? s.replace("-", " "));
  return (
    <div className="flex flex-wrap gap-1.5">
      {(names.length ? names : ["Sports venue"]).map((n) => (
        <span key={n} className="rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-medium text-brand-800 capitalize">
          {n}
        </span>
      ))}
      {place.kind === "academy" && <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">Academy</span>}
    </div>
  );
}

export function PlaceCard({ place, city, highlighted, onHover }: { place: Place; city: string; highlighted?: boolean; onHover?: (id: string | null) => void }) {
  return (
    <article
      onMouseEnter={() => onHover?.(place.id)}
      onMouseLeave={() => onHover?.(null)}
      className={`card relative flex flex-col p-4 transition hover:shadow-md ${highlighted ? "ring-2 ring-brand-600" : ""}`}
    >
      <h3 className="font-bold text-slate-900">
        <Link to={placePath(city, place)} className="after:absolute after:inset-0 hover:text-brand-800">
          {place.name}
        </Link>
      </h3>
      <p className="mt-1 flex items-start gap-1 text-sm text-slate-500">
        <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span className="line-clamp-2">{placeAddress(place)}</span>
      </p>
      <div className="mt-3">
        <PlaceSports place={place} />
      </div>
      <div className="mt-auto flex items-center justify-between gap-2 pt-3 text-xs">
        <span className="text-slate-500">Not bookable here yet</span>
        {place.phone && (
          <a href={`tel:${place.phone}`} className="relative z-10 inline-flex items-center gap-1 font-semibold text-brand-700 hover:underline" aria-label={`Call ${place.name}`}>
            <Phone className="h-3.5 w-3.5" aria-hidden="true" /> Call
          </a>
        )}
      </div>
    </article>
  );
}

export function PlacesCredit({ updatedAt }: { updatedAt?: string }) {
  return (
    <p className="text-xs text-slate-500">
      {updatedAt && <>Updated {new Date(updatedAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })}. </>}
      Listings from{" "}
      <a href="https://overturemaps.org" target="_blank" rel="noopener noreferrer" className="underline">
        Overture Maps Foundation
      </a>{" "}
      and ©{" "}
      <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer" className="underline">
        OpenStreetMap contributors
      </a>
      . Details can be out of date, so call before you go.
    </p>
  );
}
