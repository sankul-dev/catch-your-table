import { CalendarX2 } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { SlotList, StatusBadge } from "@/components/BookingBits";
import { EmptyState, PageLoader } from "@/components/ui";
import { VenuePhoto } from "@/components/VenueCard";
import { errorMessage } from "@/lib/api";
import { useMyBookings } from "@/lib/bookings";
import { formatPaise } from "@/lib/format";
import { useTitle } from "@/lib/useTitle";

export default function MyBookingsPage() {
  useTitle("My bookings");
  const [params, setParams] = useSearchParams();
  const scope = params.get("tab") === "past" ? "past" : "upcoming";
  const { data, isPending, isError, error } = useMyBookings(scope);

  return (
    <div className="container-page max-w-4xl py-10">
      <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">My bookings</h1>
      <div className="mt-6 flex gap-2 border-b border-slate-200" role="tablist">
        {(["upcoming", "past"] as const).map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={scope === t}
            onClick={() => setParams(t === "past" ? { tab: "past" } : {}, { replace: true })}
            className={`-mb-px border-b-2 px-4 py-2.5 text-sm font-semibold capitalize ${scope === t ? "border-brand-700 text-brand-800" : "border-transparent text-slate-500 hover:text-slate-800"}`}
          >
            {t === "upcoming" ? "Upcoming" : "Past & cancelled"}
          </button>
        ))}
      </div>

      <div className="mt-6">
        {isPending ? (
          <PageLoader />
        ) : isError ? (
          <EmptyState title="Couldn't load your bookings">{errorMessage(error)}</EmptyState>
        ) : data.length === 0 ? (
          <EmptyState icon={<CalendarX2 className="h-6 w-6" />} title={scope === "upcoming" ? "No upcoming bookings" : "Nothing here yet"} action={<Link to="/venues" className="btn-primary">Find a venue</Link>}>
            {scope === "upcoming" ? "When you book a slot, it will show up here." : "Your completed and cancelled bookings will appear here."}
          </EmptyState>
        ) : (
          <ul className="space-y-4">
            {data.map((b) => (
              <li key={b.id}>
                <Link to={b.status === "PENDING_PAYMENT" ? `/checkout/${b.id}` : `/bookings/${b.id}`} className="card flex gap-4 p-4 transition hover:shadow-md">
                  <VenuePhoto photo={b.venue.photo} sport={b.slots[0]?.sport.slug} className="hidden h-24 w-32 shrink-0 rounded-xl sm:block" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="font-bold text-slate-900">{b.venue.name}</h2>
                      <StatusBadge status={b.status} />
                    </div>
                    <p className="text-xs text-slate-500">
                      {b.code} · {b.venue.city}
                    </p>
                    <div className="mt-2">
                      <SlotList slots={b.slots} compact />
                    </div>
                  </div>
                  <div className="shrink-0 text-right font-bold text-slate-900">{formatPaise(b.totalPaise)}</div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
