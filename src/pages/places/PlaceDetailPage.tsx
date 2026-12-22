import { Building2, Clock, ExternalLink, Globe, MapPin, Navigation, Phone } from "lucide-react";
import { lazy, Suspense } from "react";
import { Link, useParams } from "react-router-dom";
import { googleMapsUrl, placeAddress, PlacesCredit, PlaceSports } from "@/components/PlaceCard";
import { EmptyState, PageLoader } from "@/components/ui";
import { useOnline, usePlaces } from "@/lib/offline";
import { useTitle } from "@/lib/useTitle";

const SinglePointMap = lazy(() => import("@/components/Map").then((m) => ({ default: m.SinglePointMap })));

export default function PlaceDetailPage() {
  const { city = "", slug = "" } = useParams();
  const online = useOnline();
  const places = usePlaces([city]);
  const data = places.cities[0];
  const place = data?.listings.find((p) => p.slug === slug);
  useTitle(place ? `${place.name}, ${data!.city}` : "Place");

  if (places.isPending) return <PageLoader label="Loading…" />;
  if (!place || !data) {
    return (
      <div className="container-page py-16">
        <EmptyState title={data ? "We don't list this place any more" : "Couldn't load this place"} action={<Link to="/venues" className="btn-primary">Browse venues</Link>}>
          {data ? "It may have closed or changed its name." : online ? "The link may be wrong, or our listings are briefly unavailable." : "It hasn't been saved on this device yet. Try again with internet."}
        </EmptyState>
      </div>
    );
  }

  return (
    <div className="container-page max-w-4xl py-6">
      <nav className="mb-4 text-sm text-slate-500" aria-label="Breadcrumb">
        <Link to="/venues" className="hover:text-brand-700">
          Venues
        </Link>
        <span className="mx-1.5">/</span>
        <Link to={`/venues?city=${encodeURIComponent(data.city)}`} className="hover:text-brand-700">
          {data.city}
        </Link>
        <span className="mx-1.5">/</span>
        <span className="text-slate-800">{place.name}</span>
      </nav>
      <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">{place.name}</h1>
      <p className="mt-2 flex items-start gap-1.5 text-slate-600">
        <MapPin className="mt-1 h-4 w-4 shrink-0" aria-hidden="true" /> {placeAddress(place)}
      </p>
      <div className="mt-3">
        <PlaceSports place={place} />
      </div>

      <div className="mt-6 rounded-2xl border border-amber-accent/40 bg-white p-5">
        <p className="font-bold text-slate-900">You can't book this place here yet</p>
        <p className="mt-1 text-sm text-slate-600">We don't have its prices or free slots. Contact the venue directly to check timings and book.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          {place.phone && (
            <a href={`tel:${place.phone}`} className="btn-primary">
              <Phone className="h-4 w-4" aria-hidden="true" /> Call {place.phone}
            </a>
          )}
          <a href={`https://www.google.com/maps/dir/?api=1&destination=${place.lat},${place.lng}`} target="_blank" rel="noopener noreferrer" className="btn-secondary">
            <Navigation className="h-4 w-4" aria-hidden="true" /> Directions
          </a>
          <a href={googleMapsUrl(place)} target="_blank" rel="noopener noreferrer" className="btn-secondary">
            <ExternalLink className="h-4 w-4" aria-hidden="true" /> Reviews on Google Maps
          </a>
          {place.website && (
            <a href={place.website} target="_blank" rel="noopener noreferrer nofollow" className="btn-secondary">
              <Globe className="h-4 w-4" aria-hidden="true" /> Website
            </a>
          )}
        </div>
        {place.hours && (
          <p className="mt-4 flex items-center gap-2 text-sm text-slate-700">
            <Clock className="h-4 w-4" aria-hidden="true" /> {place.hours}
          </p>
        )}
      </div>

      <div className="mt-8 overflow-hidden rounded-2xl border border-slate-200">
        <Suspense fallback={<div className="h-64 animate-pulse bg-slate-100" />}>
          <SinglePointMap lat={place.lat} lng={place.lng} label={place.name} />
        </Suspense>
      </div>

      <div className="mt-8 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-brand-950 p-6 text-white">
        <div>
          <p className="flex items-center gap-2 font-bold">
            <Building2 className="h-5 w-5" aria-hidden="true" /> Is this your venue?
          </p>
          <p className="mt-1 text-sm text-brand-100/90">List it free and take bookings online.</p>
        </div>
        <Link to="/list-your-venue" className="btn bg-amber-accent text-brand-950 hover:bg-amber-soft">
          List your venue
        </Link>
      </div>

      <div className="mt-6 space-y-2">
        <PlacesCredit updatedAt={data.updatedAt} />
        <p className="text-xs text-slate-500">
          Something wrong, or want this removed?{" "}
          <Link to="/contact" className="underline">
            Tell us
          </Link>
          .
        </p>
      </div>
    </div>
  );
}
