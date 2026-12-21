import { useState } from "react";
import { Link } from "react-router-dom";
import { EmptyState, Spinner } from "@/components/ui";
import { formatDate, formatPaise, formatTime } from "@/lib/format";
import { useOwnerBookings } from "@/lib/owner";

export function OwnerBookingsTable({ venueId }: { venueId?: string }) {
  const [scope, setScope] = useState<"upcoming" | "past" | "cancelled">("upcoming");
  const [page, setPage] = useState(1);
  const { data, isPending } = useOwnerBookings(scope, page, venueId);
  return (
    <div>
      <div className="flex gap-2" role="tablist">
        {(["upcoming", "past", "cancelled"] as const).map((s) => (
          <button
            key={s}
            type="button"
            role="tab"
            aria-selected={scope === s}
            onClick={() => {
              setScope(s);
              setPage(1);
            }}
            className={`rounded-full px-3.5 py-1.5 text-sm font-medium capitalize ${scope === s ? "bg-brand-700 text-white" : "bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50"}`}
          >
            {s}
          </button>
        ))}
      </div>
      <div className="card mt-4 overflow-x-auto">
        {isPending ? (
          <div className="flex justify-center p-8">
            <Spinner />
          </div>
        ) : !data || data.bookings.length === 0 ? (
          <EmptyState title={`No ${scope} bookings`} />
        ) : (
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500 uppercase">
              <tr>
                <th className="px-4 py-3">Booking</th>
                <th className="px-4 py-3">When</th>
                <th className="px-4 py-3">Player</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.bookings.map((b) => (
                <tr key={b.id} className="align-top">
                  <td className="px-4 py-3">
                    {b.source === "ONLINE" ? (
                      <Link to={`/bookings/${b.id}`} className="font-semibold text-brand-800 hover:underline">
                        {b.code}
                      </Link>
                    ) : (
                      <span className="font-semibold">{b.code}</span>
                    )}
                    {!venueId && <div className="text-xs text-slate-500">{b.venueName}</div>}
                  </td>
                  <td className="px-4 py-3">
                    {b.slots.map((s, i) => (
                      <div key={i}>
                        {formatDate(s.start, { day: "numeric", month: "short" })}, {formatTime(s.start)}–{formatTime(s.end)} · {s.courtName}
                      </div>
                    ))}
                  </td>
                  <td className="px-4 py-3">
                    {b.player ? (
                      <>
                        <div>{b.player.name}</div>
                        {b.player.phone && (
                          <a href={`tel:${b.player.phone}`} className="text-xs text-brand-700">
                            {b.player.phone}
                          </a>
                        )}
                      </>
                    ) : (
                      <span className="text-slate-500">{b.note ?? "Walk-in"}</span>
                    )}
                  </td>
                  <td className="px-4 py-3">{b.source === "ONLINE" ? "Online" : "Walk-in"}</td>
                  <td className="px-4 py-3 text-right font-semibold">{formatPaise(b.totalPaise)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {data && data.pages > 1 && (
        <div className="mt-3 flex items-center gap-2 text-sm">
          <button type="button" className="btn-secondary py-1.5" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            Previous
          </button>
          <span className="text-slate-600">
            Page {page} of {data.pages}
          </span>
          <button type="button" className="btn-secondary py-1.5" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>
            Next
          </button>
        </div>
      )}
    </div>
  );
}
