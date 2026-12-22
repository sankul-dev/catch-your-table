import { MapPin, Star } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { formatPaise } from "@/lib/format";
import type { VenueCard as VenueCardT } from "../../shared/types";
import { SportArt } from "./SportArt";

export function Rating({ avg, count, className = "" }: { avg: number; count: number; className?: string }) {
  if (count === 0) return <span className={`text-xs font-medium text-slate-500 ${className}`}>New</span>;
  return (
    <span className={`inline-flex items-center gap-1 text-sm ${className}`} aria-label={`Rated ${avg} out of 5 from ${count} reviews`}>
      <Star className="h-4 w-4 fill-amber-400 text-amber-400" aria-hidden="true" />
      <span className="font-semibold text-slate-900">{avg.toFixed(1)}</span>
      <span className="text-slate-500">({count})</span>
    </span>
  );
}

export function SampleTag({ className = "" }: { className?: string }) {
  return (
    <span className={`rounded-md bg-slate-900/80 px-2 py-0.5 text-xs font-semibold text-white ${className}`} title="A made-up venue for trying out booking">
      Sample
    </span>
  );
}

export function VenuePhoto({ photo, sport, className }: { photo: { url: string; alt: string } | null; sport?: string; className: string }) {
  const [failed, setFailed] = useState<string | null>(null);
  if (photo && failed !== photo.url)
    return <img src={photo.url} alt={photo.alt} loading="lazy" decoding="async" onError={() => setFailed(photo.url)} className={`${className} object-cover`} />;
  return <SportArt slug={sport ?? "badminton"} className={className} />;
}

export function VenueCard({ venue, date, highlighted, onHover }: { venue: VenueCardT; date?: string; highlighted?: boolean; onHover?: (id: string | null) => void }) {
  const to = `/venues/${venue.slug}${date ? `?date=${date}` : ""}`;
  return (
    <Link
      to={to}
      onMouseEnter={() => onHover?.(venue.id)}
      onMouseLeave={() => onHover?.(null)}
      className={`group card flex flex-col overflow-hidden transition hover:-translate-y-0.5 hover:shadow-md ${highlighted ? "ring-2 ring-brand-600" : ""}`}
    >
      <div className="relative overflow-hidden">
        <VenuePhoto photo={venue.photo} sport={venue.sports[0]?.slug} className="aspect-[16/10] w-full transition duration-300 group-hover:scale-[1.03]" />
        {venue.isSample && <SampleTag className="absolute top-3 left-3" />}
        {venue.minPricePaise !== null && (
          <span className="absolute right-3 bottom-3 rounded-lg bg-white/95 px-2.5 py-1 text-sm font-bold text-slate-900 shadow">
            {formatPaise(venue.minPricePaise)}
            <span className="font-medium text-slate-500"> onwards</span>
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-start justify-between gap-3">
          <h3 className="font-bold text-slate-900 group-hover:text-brand-800">{venue.name}</h3>
          <Rating avg={venue.ratingAvg} count={venue.ratingCount} className="shrink-0" />
        </div>
        <p className="mt-1 flex items-start gap-1 text-sm text-slate-500">
          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="line-clamp-1">
            {venue.addressLine}, {venue.city}
          </span>
        </p>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {venue.sports.map((s) => (
            <span key={s.slug} className="rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-medium text-brand-800">
              {s.name}
            </span>
          ))}
        </div>
      </div>
    </Link>
  );
}

export function VenueCardSkeleton() {
  return (
    <div className="card overflow-hidden" aria-hidden="true">
      <div className="aspect-[16/10] animate-pulse bg-slate-200" />
      <div className="space-y-2 p-4">
        <div className="h-4 w-2/3 animate-pulse rounded bg-slate-200" />
        <div className="h-3 w-1/2 animate-pulse rounded bg-slate-100" />
        <div className="h-5 w-1/3 animate-pulse rounded-full bg-slate-100" />
      </div>
    </div>
  );
}
