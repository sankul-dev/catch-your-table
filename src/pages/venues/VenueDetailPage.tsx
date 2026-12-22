import { CheckCircle2, ChevronLeft, ChevronRight, Clock, MapPin, Phone, ShieldCheck } from "lucide-react";
import { lazy, Suspense, useEffect, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Alert, EmptyState, PageLoader, Spinner } from "@/components/ui";
import { Rating, SampleTag, VenuePhoto } from "@/components/VenueCard";
import { useOnline } from "@/lib/offline";
import { ApiError, api, errorMessage } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatPaise, minutesToLabel } from "@/lib/format";
import { useTitle } from "@/lib/useTitle";
import { addDaysStr, useVenue } from "@/lib/venues";
import { useQueryClient } from "@tanstack/react-query";
import type { VenueDetail } from "../../../shared/types";
import { type SelectedSlot, SlotPicker } from "./SlotPicker";
import { VenueReviews } from "./VenueReviews";

const SinglePointMap = lazy(() => import("@/components/Map").then((m) => ({ default: m.SinglePointMap })));
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function Gallery({ venue }: { venue: VenueDetail }) {
  const [i, setI] = useState(0);
  const photos = venue.photos;
  if (photos.length === 0) return <VenuePhoto photo={null} sport={venue.sports[0]?.slug} className="aspect-[16/9] w-full rounded-2xl" />;
  const p = photos[i]!;
  return (
    <div>
      <div className="relative overflow-hidden rounded-2xl bg-slate-100">
        <img src={p.url} alt={p.alt || venue.name} className="aspect-[16/9] w-full object-cover" />
        {photos.length > 1 && (
          <>
            <button type="button" onClick={() => setI((i - 1 + photos.length) % photos.length)} className="absolute top-1/2 left-3 -translate-y-1/2 rounded-full bg-white/90 p-2 shadow hover:bg-white" aria-label="Previous photo">
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button type="button" onClick={() => setI((i + 1) % photos.length)} className="absolute top-1/2 right-3 -translate-y-1/2 rounded-full bg-white/90 p-2 shadow hover:bg-white" aria-label="Next photo">
              <ChevronRight className="h-5 w-5" />
            </button>
            <span className="absolute right-3 bottom-3 rounded-full bg-black/60 px-2.5 py-0.5 text-xs text-white">
              {i + 1} / {photos.length}
            </span>
          </>
        )}
      </div>
      {photos.length > 1 && (
        <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
          {photos.map((ph, idx) => (
            <button key={ph.id} type="button" onClick={() => setI(idx)} aria-label={`Show photo ${idx + 1}`} className={`shrink-0 overflow-hidden rounded-lg ring-2 ${idx === i ? "ring-brand-600" : "ring-transparent"}`}>
              <img src={ph.url} alt="" className="h-16 w-24 object-cover" loading="lazy" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function selectionKey(slug: string) {
  return `cyt:selection:${slug}`;
}

export default function VenueDetailPage() {
  const { slug = "" } = useParams();
  const [params, setParams] = useSearchParams();
  const { data: venue, isPending, isError, error } = useVenue(slug);
  const { user } = useAuth();
  const online = useOnline();
  const navigate = useNavigate();
  const qc = useQueryClient();
  useTitle(venue ? `${venue.name}, ${venue.city}` : "Venue");

  const [selected, setSelected] = useState<SelectedSlot[]>([]);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [booking, setBooking] = useState(false);
  const sport = params.get("sport") ?? "";

  const rawDate = params.get("date");
  const date = venue && rawDate && rawDate >= venue.today && rawDate <= addDaysStr(venue.today, venue.bookingWindowDays) ? rawDate : (venue?.today ?? "");

  // Restore a selection saved before sign-in.
  useEffect(() => {
    if (!venue) return;
    const saved = sessionStorage.getItem(selectionKey(venue.slug));
    if (saved) {
      try {
        const parsed = JSON.parse(saved) as { date: string; slots: SelectedSlot[] };
        if (parsed.date === date) setSelected(parsed.slots);
      } catch {
        /* ignore corrupt storage */
      }
      sessionStorage.removeItem(selectionKey(venue.slug));
    }
  }, [venue, date]);

  if (isPending) return <PageLoader label="Loading venue…" />;
  if (isError || !venue) {
    return (
      <div className="container-page py-16">
        <EmptyState title={error instanceof ApiError && error.status === 404 ? "Venue not found" : "Couldn't load this venue"} action={<Link to="/venues" className="btn-primary">Browse venues</Link>}>
          {error instanceof ApiError && error.status === 404 ? "It may have been removed or the link is wrong." : errorMessage(error)}
        </EmptyState>
      </div>
    );
  }

  const setDate = (d: string) => {
    setSelected([]);
    setBookingError(null);
    const next = new URLSearchParams(params);
    next.set("date", d);
    setParams(next, { replace: true });
  };
  const setSport = (s: string) => {
    const next = new URLSearchParams(params);
    if (s) next.set("sport", s);
    else next.delete("sport");
    setParams(next, { replace: true });
  };
  const toggle = (slot: SelectedSlot) => {
    setBookingError(null);
    setSelected((cur) => (cur.some((s) => s.courtId === slot.courtId && s.start === slot.start) ? cur.filter((s) => !(s.courtId === slot.courtId && s.start === slot.start)) : [...cur, slot].sort((a, b) => a.start.localeCompare(b.start) || a.courtName.localeCompare(b.courtName))));
  };
  const total = selected.reduce((sum, s) => sum + s.pricePaise, 0);

  const book = async () => {
    if (!user) {
      sessionStorage.setItem(selectionKey(venue.slug), JSON.stringify({ date, slots: selected }));
      navigate(`/login?next=${encodeURIComponent(`/venues/${venue.slug}?date=${date}`)}`);
      return;
    }
    setBooking(true);
    setBookingError(null);
    try {
      const res = await api.post<{ booking: { id: string } }>("/bookings", {
        venueId: venue.id,
        slots: selected.map((s) => ({ courtId: s.courtId, start: s.start })),
      });
      navigate(`/checkout/${res.booking.id}`);
    } catch (err) {
      setBookingError(errorMessage(err));
      if (err instanceof ApiError && err.status === 409) {
        setSelected([]);
        await qc.invalidateQueries({ queryKey: ["availability", venue.slug] });
      }
    } finally {
      setBooking(false);
    }
  };

  const unapproved = venue.status !== "APPROVED";

  return (
    <div className="container-page py-6">
      {unapproved && (
        <div className="mb-4">
          <Alert kind="info">Preview: this venue isn't live yet (status: {venue.status.replace("_", " ").toLowerCase()}). Only you can see this page.</Alert>
        </div>
      )}
      <nav className="mb-4 text-sm text-slate-500" aria-label="Breadcrumb">
        <Link to="/venues" className="hover:text-brand-700">
          Venues
        </Link>
        <span className="mx-1.5">/</span>
        <Link to={`/venues?city=${encodeURIComponent(venue.city)}`} className="hover:text-brand-700">
          {venue.city}
        </Link>
        <span className="mx-1.5">/</span>
        <span className="text-slate-800">{venue.name}</span>
      </nav>

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">{venue.name}</h1>
          {venue.isSample && (
            <p className="mt-2 flex items-center gap-2 text-sm text-slate-600">
              <SampleTag /> A made-up venue so you can try booking.
            </p>
          )}
          <p className="mt-1 flex items-center gap-1.5 text-slate-600">
            <MapPin className="h-4 w-4" aria-hidden="true" /> {venue.addressLine}, {venue.city} {venue.pincode}
          </p>
        </div>
        <Rating avg={venue.ratingAvg} count={venue.ratingCount} className="text-base" />
      </div>

      <div className="mt-6 grid gap-8 lg:grid-cols-[1fr_380px]">
        <div className="min-w-0 space-y-10">
          <Gallery venue={venue} />

          <section aria-labelledby="slots-h" id="book">
            <h2 id="slots-h" className="mb-4 text-xl font-bold text-slate-900">
              Book a slot
            </h2>
            {online ? (
              <SlotPicker venue={venue} date={date} onDateChange={setDate} sport={sport} onSportChange={setSport} selected={selected} onToggle={toggle} />
            ) : (
              <Alert kind="info">You're offline, so we can't check which slots are free. They'll load as soon as you reconnect.</Alert>
            )}
          </section>

          {venue.description && (
            <section aria-labelledby="about-h">
              <h2 id="about-h" className="text-xl font-bold text-slate-900">
                About this venue
              </h2>
              <p className="mt-2 whitespace-pre-line text-slate-700">{venue.description}</p>
            </section>
          )}

          {venue.amenities.length > 0 && (
            <section aria-labelledby="amen-h">
              <h2 id="amen-h" className="text-xl font-bold text-slate-900">
                Amenities
              </h2>
              <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                {venue.amenities.map((a) => (
                  <li key={a} className="flex items-center gap-2 text-sm text-slate-700">
                    <CheckCircle2 className="h-4 w-4 text-brand-600" aria-hidden="true" /> {a}
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section aria-labelledby="hours-h" className="grid gap-8 sm:grid-cols-2">
            <div>
              <h2 id="hours-h" className="text-xl font-bold text-slate-900">
                Opening hours
              </h2>
              <dl className="mt-3 space-y-1.5 text-sm">
                {DAYS.map((d, idx) => {
                  const h = venue.openingHours.find((x) => x.dayOfWeek === idx);
                  return (
                    <div key={d} className="flex justify-between gap-4">
                      <dt className="text-slate-600">{d}</dt>
                      <dd className="font-medium text-slate-900">{h ? `${minutesToLabel(h.opensAt)} – ${minutesToLabel(h.closesAt)}` : "Closed"}</dd>
                    </div>
                  );
                })}
              </dl>
            </div>
            <div>
              <h2 className="text-xl font-bold text-slate-900">Cancellation policy</h2>
              <p className="mt-3 flex gap-2 text-sm text-slate-700">
                <ShieldCheck className="h-5 w-5 shrink-0 text-brand-600" aria-hidden="true" />
                <span>
                  {venue.freeCancellationHours > 0 ? (
                    <>
                      Free cancellation up to <strong>{venue.freeCancellationHours} hours</strong> before your slot.{" "}
                    </>
                  ) : (
                    <>Free cancellation until your slot starts. </>
                  )}
                  {venue.freeCancellationHours > 0 &&
                    (venue.lateCancelRefundPct > 0 ? `After that, you get a ${venue.lateCancelRefundPct}% refund.` : "After that, bookings are non-refundable.")}
                </span>
              </p>
              {venue.rules && (
                <>
                  <h3 className="mt-5 font-semibold text-slate-900">Venue rules</h3>
                  <p className="mt-1 text-sm whitespace-pre-line text-slate-700">{venue.rules}</p>
                </>
              )}
            </div>
          </section>

          {!unapproved && <VenueReviews venueId={venue.id} />}

          {venue.latitude !== null && venue.longitude !== null && (
            <section aria-labelledby="loc-h">
              <h2 id="loc-h" className="text-xl font-bold text-slate-900">
                Location
              </h2>
              <div className="mt-3 overflow-hidden rounded-2xl border border-slate-200">
                <Suspense fallback={<div className="h-64 animate-pulse bg-slate-100" />}>
                  <SinglePointMap lat={venue.latitude} lng={venue.longitude} label={venue.name} />
                </Suspense>
              </div>
              <a
                className="mt-2 inline-block text-sm font-semibold text-brand-700 hover:underline"
                href={`https://www.google.com/maps/dir/?api=1&destination=${venue.latitude},${venue.longitude}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                Get directions →
              </a>
            </section>
          )}
        </div>

        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className="card p-5">
            <h2 className="font-bold text-slate-900">Your booking</h2>
            {selected.length === 0 ? (
              <p className="mt-2 text-sm text-slate-600">
                Pick one or more free slots to continue.
                {venue.minPricePaise !== null && <span className="mt-2 block">Prices from {formatPaise(venue.minPricePaise)} per slot.</span>}
              </p>
            ) : (
              <>
                <ul className="mt-3 divide-y divide-slate-100 text-sm">
                  {selected.map((s) => (
                    <li key={s.courtId + s.start} className="flex items-center justify-between gap-3 py-2">
                      <span>
                        <span className="block font-medium text-slate-900">{s.courtName}</span>
                        <span className="flex items-center gap-1 text-slate-500">
                          <Clock className="h-3.5 w-3.5" aria-hidden="true" /> {minutesToLabel(s.startMinute)} – {minutesToLabel(s.endMinute)}
                        </span>
                      </span>
                      <span className="flex items-center gap-2">
                        <span className="font-semibold">{formatPaise(s.pricePaise)}</span>
                        <button type="button" onClick={() => toggle(s)} className="text-xs text-slate-400 hover:text-red-600" aria-label={`Remove ${s.courtName} slot`}>
                          ✕
                        </button>
                      </span>
                    </li>
                  ))}
                </ul>
                <div className="mt-3 flex items-center justify-between border-t border-slate-200 pt-3">
                  <span className="font-semibold text-slate-900">Total</span>
                  <span className="text-xl font-extrabold text-slate-900">{formatPaise(total)}</span>
                </div>
                <p className="mt-1 text-xs text-slate-500">No booking fees. Taxes included.</p>
              </>
            )}
            {bookingError && (
              <div className="mt-3">
                <Alert>{bookingError}</Alert>
              </div>
            )}
            <button type="button" className="btn-primary mt-4 w-full py-3" disabled={selected.length === 0 || booking || unapproved} onClick={book}>
              {booking && <Spinner className="h-4 w-4" />}
              {user ? "Continue to payment" : "Sign in to book"}
            </button>
            <p className="mt-2 text-center text-xs text-slate-500">Slots are held for 10 minutes while you pay.</p>
          </div>
          {venue.phone && (
            <a href={`tel:${venue.phone}`} className="mt-3 flex items-center justify-center gap-2 text-sm text-slate-600 hover:text-brand-700">
              <Phone className="h-4 w-4" aria-hidden="true" /> Call the venue
            </a>
          )}
        </aside>
      </div>

      {selected.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white p-3 shadow-[0_-4px_12px_rgba(0,0,0,0.06)] lg:hidden">
          <div className="container-page flex items-center justify-between gap-3">
            <div>
              <p className="text-xs text-slate-500">
                {selected.length} {selected.length === 1 ? "slot" : "slots"}
              </p>
              <p className="text-lg font-extrabold">{formatPaise(total)}</p>
            </div>
            <button type="button" className="btn-primary px-6 py-3" disabled={booking || unapproved} onClick={book}>
              {booking && <Spinner className="h-4 w-4" />}
              {user ? "Continue" : "Sign in to book"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
