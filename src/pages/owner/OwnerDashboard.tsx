import { Building2, CalendarDays, IndianRupee, Plus, Wallet } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { EmptyState, PageLoader } from "@/components/ui";
import { VenuePhoto } from "@/components/VenueCard";
import { errorMessage } from "@/lib/api";
import { formatPaise } from "@/lib/format";
import { useOwnerStats, useOwnerVenues, VENUE_STATUS } from "@/lib/owner";
import { useTitle } from "@/lib/useTitle";
import { OwnerBookingsTable } from "./OwnerBookingsTable";
import { EarningsChart } from "./EarningsChart";

export function StatTile({ label, value, hint, Icon }: { label: string; value: string; hint?: string; Icon: typeof Wallet }) {
  return (
    <div className="card p-5">
      <div className="flex items-center gap-2 text-sm text-slate-500">
        <Icon className="h-4 w-4" aria-hidden="true" /> {label}
      </div>
      <p className="mt-2 text-2xl font-extrabold text-slate-900">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

export default function OwnerDashboard() {
  useTitle("Venue dashboard");
  const venues = useOwnerVenues();
  const [days, setDays] = useState(30);
  const stats = useOwnerStats(days);

  if (venues.isPending) return <PageLoader />;
  if (venues.isError) return <div className="container-page py-16"><EmptyState title="Couldn't load your venues">{errorMessage(venues.error)}</EmptyState></div>;

  return (
    <div className="container-page py-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">Venue dashboard</h1>
        <Link to="/owner/venues/new" className="btn-primary">
          <Plus className="h-4 w-4" aria-hidden="true" /> Add a venue
        </Link>
      </div>

      {venues.data.length === 0 ? (
        <div className="mt-8">
          <EmptyState icon={<Building2 className="h-6 w-6" />} title="List your first venue" action={<Link to="/owner/venues/new" className="btn-primary">Add a venue</Link>}>
            Add your venue's details, courts, prices and photos. Once we approve it, players can book you online.
          </EmptyState>
        </div>
      ) : (
        <>
          <section className="mt-8" aria-labelledby="earn-h">
            <div className="flex items-center justify-between">
              <h2 id="earn-h" className="text-lg font-bold text-slate-900">
                Earnings
              </h2>
              <select aria-label="Period" className="input w-auto py-1.5" value={days} onChange={(e) => setDays(Number(e.target.value))}>
                <option value={7}>Last 7 days</option>
                <option value={30}>Last 30 days</option>
                <option value={90}>Last 90 days</option>
                <option value={365}>Last 12 months</option>
              </select>
            </div>
            {stats.data && (
              <>
                <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <StatTile Icon={CalendarDays} label="Online bookings" value={String(stats.data.onlineBookings)} hint={`${stats.data.cancelledBookings} cancelled`} />
                  <StatTile Icon={IndianRupee} label="Collected online" value={formatPaise(stats.data.grossPaise)} hint={`${formatPaise(stats.data.refundsPaise)} refunded`} />
                  <StatTile Icon={Wallet} label="Your payout" value={formatPaise(stats.data.payoutPaise)} hint={`After ${formatPaise(stats.data.commissionPaise)} commission`} />
                  <StatTile Icon={Building2} label="Walk-in revenue" value={formatPaise(stats.data.walkInPaise)} hint="Recorded by you, no commission" />
                </div>
                <div className="card mt-4 p-5">
                  <EarningsChart series={stats.data.series} />
                </div>
              </>
            )}
          </section>

          <section className="mt-10" aria-labelledby="venues-h">
            <h2 id="venues-h" className="text-lg font-bold text-slate-900">
              Your venues
            </h2>
            <ul className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {venues.data.map((v) => (
                <li key={v.id} className="card overflow-hidden">
                  <VenuePhoto photo={v.photo} sport={v.sports[0]?.slug} className="aspect-[16/8] w-full" />
                  <div className="p-4">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-bold text-slate-900">{v.name}</h3>
                      <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${VENUE_STATUS[v.status].className}`}>{VENUE_STATUS[v.status].label}</span>
                    </div>
                    <p className="text-sm text-slate-500">
                      {v.city} · {v.courtCount} {v.courtCount === 1 ? "court" : "courts"}
                    </p>
                    {v.status === "REJECTED" && v.rejectionReason && <p className="mt-2 rounded-lg bg-red-50 p-2 text-xs text-red-700">{v.rejectionReason}</p>}
                    <div className="mt-4 flex flex-wrap gap-2">
                      <Link to={`/owner/venues/${v.id}`} className="btn-primary py-2 text-xs">
                        Manage
                      </Link>
                      <Link to={`/owner/venues/${v.id}?tab=calendar`} className="btn-secondary py-2 text-xs">
                        Calendar
                      </Link>
                      <Link to={`/venues/${v.slug}`} className="btn-ghost py-2 text-xs">
                        {v.status === "APPROVED" ? "View page" : "Preview"}
                      </Link>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <section className="mt-10" aria-labelledby="bk-h">
            <h2 id="bk-h" className="text-lg font-bold text-slate-900">
              Bookings
            </h2>
            <div className="mt-4">
              <OwnerBookingsTable />
            </div>
          </section>
        </>
      )}
    </div>
  );
}
