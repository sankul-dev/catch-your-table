import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { clsx } from "clsx";
import { Ban, ChevronLeft, ChevronRight, UserPlus, X } from "lucide-react";
import { Alert, EmptyState, PageLoader, Spinner } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { formatDate, formatPaise, formatTime } from "@/lib/format";
import { type CalendarSlot, type OwnerVenue, useOwnerCalendar } from "@/lib/owner";
import { addDaysStr, todayIST } from "@/lib/venues";

type Selected = { courtId: string; start: string; courtName: string; end: string; pricePaise: number };

const SOURCE_LABEL = { ONLINE: "Online", WALK_IN: "Walk-in", BLOCK: "Blocked" } as const;

function slotClass(s: CalendarSlot, selected: boolean) {
  if (selected) return "border-brand-600 bg-brand-600 text-white";
  if (s.booking?.source === "BLOCK") return "border-slate-300 bg-slate-200 text-slate-700";
  if (s.booking?.source === "WALK_IN") return "border-amber-300 bg-amber-50 text-amber-900";
  if (s.booking) return "border-emerald-300 bg-emerald-50 text-emerald-900";
  if (s.status === "past") return "border-slate-100 bg-slate-50 text-slate-400";
  return "border-slate-200 bg-white text-slate-800 hover:border-brand-500";
}

export function OwnerCalendar({ venue }: { venue: OwnerVenue }) {
  const today = todayIST();
  const [date, setDate] = useState(today);
  const cal = useOwnerCalendar(venue.id, date);
  const qc = useQueryClient();
  const [selected, setSelected] = useState<Selected[]>([]);
  const [open, setOpen] = useState<{ slot: CalendarSlot; courtName: string } | null>(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  function changeDate(d: string) {
    setDate(d);
    setSelected([]);
    setOpen(null);
    setError(null);
    setNotice(null);
  }

  function toggle(courtId: string, courtName: string, s: CalendarSlot) {
    setNotice(null);
    if (s.booking) {
      setOpen({ slot: s, courtName });
      return;
    }
    if (s.status !== "available") return;
    setOpen(null);
    setSelected((sel) =>
      sel.some((x) => x.courtId === courtId && x.start === s.start)
        ? sel.filter((x) => !(x.courtId === courtId && x.start === s.start))
        : sel.length >= 24
          ? sel
          : [...sel, { courtId, courtName, start: s.start, end: s.end, pricePaise: s.pricePaise }],
    );
  }

  async function refresh() {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["owner", "calendar", venue.id] }),
      qc.invalidateQueries({ queryKey: ["owner", "bookings"] }),
      qc.invalidateQueries({ queryKey: ["owner", "stats"] }),
    ]);
  }

  async function create(kind: "WALK_IN" | "BLOCK") {
    setError(null);
    setNotice(null);
    setBusy(kind);
    try {
      const { booking } = await api.post<{ booking: { id: string; code: string } }>(`/owner/venues/${venue.id}/bookings`, {
        kind,
        note: note.trim() || undefined,
        slots: selected.map((s) => ({ courtId: s.courtId, start: s.start })),
      });
      setNotice(kind === "WALK_IN" ? `Walk-in booking ${booking.code} added.` : `Slots blocked (${booking.code}).`);
      setSelected([]);
      setNote("");
      await refresh();
    } catch (err) {
      setError(errorMessage(err));
      await refresh();
    } finally {
      setBusy(null);
    }
  }

  async function cancel(b: NonNullable<CalendarSlot["booking"]>) {
    const msg =
      b.source === "ONLINE"
        ? `Cancel booking ${b.code}? The player gets a full refund and an email.`
        : b.source === "BLOCK"
          ? "Unblock these slots?"
          : `Cancel walk-in booking ${b.code}?`;
    if (!window.confirm(msg)) return;
    setError(null);
    setBusy("cancel");
    try {
      await api.post(`/bookings/${b.id}/cancel`, { reason: b.source === "ONLINE" ? "Cancelled by venue" : undefined });
      setNotice(b.source === "BLOCK" ? "Slots unblocked." : `Booking ${b.code} cancelled.`);
      setOpen(null);
      await refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  const total = selected.reduce((s, x) => s + x.pricePaise, 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn-secondary p-2" aria-label="Previous day" onClick={() => changeDate(addDaysStr(date, -1))}>
          <ChevronLeft className="h-4 w-4" />
        </button>
        <input type="date" aria-label="Date" className="input w-auto py-1.5" value={date} onChange={(e) => e.target.value && changeDate(e.target.value)} />
        <button type="button" className="btn-secondary p-2" aria-label="Next day" onClick={() => changeDate(addDaysStr(date, 1))}>
          <ChevronRight className="h-4 w-4" />
        </button>
        {date !== today && (
          <button type="button" className="btn-ghost text-sm" onClick={() => changeDate(today)}>
            Today
          </button>
        )}
        <span className="ml-auto text-sm font-semibold text-slate-700">{formatDate(`${date}T12:00:00+05:30`, { weekday: "long", day: "numeric", month: "long" })}</span>
      </div>

      <div className="flex flex-wrap gap-3 text-xs text-slate-600">
        <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded border border-slate-200 bg-white" /> Free</span>
        <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded border border-emerald-300 bg-emerald-50" /> Online booking</span>
        <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded border border-amber-300 bg-amber-50" /> Walk-in</span>
        <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded border border-slate-300 bg-slate-200" /> Blocked</span>
      </div>

      {error && <Alert>{error}</Alert>}
      {notice && <Alert kind="success">{notice}</Alert>}

      {cal.isPending ? (
        <PageLoader label="Loading calendar…" />
      ) : cal.isError ? (
        <Alert>{errorMessage(cal.error)}</Alert>
      ) : cal.data.courts.length === 0 ? (
        <EmptyState title="No bookable courts">Add a court, or mark one as available, to see its calendar.</EmptyState>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {cal.data.courts.map((c) => (
            <section key={c.courtId} className="card p-4" aria-label={c.name}>
              <h3 className="font-bold text-slate-900">{c.name}</h3>
              <p className="mb-3 text-xs text-slate-500">{c.sport.name}</p>
              {c.slots.length === 0 ? (
                <p className="text-sm text-slate-500">Closed on this day.</p>
              ) : (
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                  {c.slots.map((s) => {
                    const sel = selected.some((x) => x.courtId === c.courtId && x.start === s.start);
                    const clickable = !!s.booking || s.status === "available";
                    return (
                      <button
                        key={s.start}
                        type="button"
                        disabled={!clickable}
                        aria-pressed={s.booking ? undefined : sel}
                        onClick={() => toggle(c.courtId, c.name, s)}
                        className={clsx("rounded-lg border px-2 py-1.5 text-left text-xs transition", slotClass(s, sel), !clickable && "cursor-not-allowed")}
                      >
                        <span className="block font-semibold">{formatTime(s.start)}</span>
                        <span className="block truncate">{s.booking ? (s.booking.playerName ?? SOURCE_LABEL[s.booking.source]) : s.status === "past" ? "Past" : formatPaise(s.pricePaise)}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
          ))}
        </div>
      )}

      {open?.slot.booking && (
        <div className="card fixed inset-x-4 bottom-4 z-40 mx-auto max-w-lg p-5 shadow-xl" role="dialog" aria-label="Booking details">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{SOURCE_LABEL[open.slot.booking.source]}</p>
              <p className="text-lg font-bold text-slate-900">{open.slot.booking.code}</p>
              <p className="text-sm text-slate-600">
                {open.courtName} · {formatTime(open.slot.start)} – {formatTime(open.slot.end)}
              </p>
              {open.slot.booking.playerName && (
                <p className="mt-1 text-sm text-slate-700">
                  {open.slot.booking.playerName}
                  {open.slot.booking.playerPhone && (
                    <>
                      {" · "}
                      <a className="text-brand-700 hover:underline" href={`tel:${open.slot.booking.playerPhone}`}>
                        {open.slot.booking.playerPhone}
                      </a>
                    </>
                  )}
                </p>
              )}
              {open.slot.booking.note && <p className="mt-1 text-sm text-slate-600">Note: {open.slot.booking.note}</p>}
            </div>
            <button type="button" className="btn-ghost p-2" aria-label="Close" onClick={() => setOpen(null)}>
              <X className="h-4 w-4" />
            </button>
          </div>
          {new Date(open.slot.end).getTime() > Date.now() && open.slot.booking.status === "CONFIRMED" && (
            <button type="button" className="btn-danger mt-4" disabled={busy !== null} onClick={() => void cancel(open.slot.booking!)}>
              {busy === "cancel" && <Spinner className="h-4 w-4" />} {open.slot.booking.source === "BLOCK" ? "Unblock" : "Cancel booking"}
            </button>
          )}
        </div>
      )}

      {selected.length > 0 && (
        <div className="card fixed inset-x-4 bottom-4 z-40 mx-auto max-w-2xl p-4 shadow-xl">
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-sm font-semibold text-slate-900">
              {selected.length} slot{selected.length === 1 ? "" : "s"} selected · {formatPaise(total)}
            </p>
            <button type="button" className="text-sm text-slate-500 hover:underline" onClick={() => setSelected([])}>
              Clear
            </button>
          </div>
          <input className="input mt-3" placeholder="Note, e.g. customer name or reason (optional)" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} aria-label="Note" />
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className="btn-primary" disabled={busy !== null} onClick={() => void create("WALK_IN")}>
              {busy === "WALK_IN" ? <Spinner className="h-4 w-4" /> : <UserPlus className="h-4 w-4" aria-hidden="true" />} Add walk-in booking
            </button>
            <button type="button" className="btn-secondary" disabled={busy !== null} onClick={() => void create("BLOCK")}>
              {busy === "BLOCK" ? <Spinner className="h-4 w-4" /> : <Ban className="h-4 w-4" aria-hidden="true" />} Block slots
            </button>
          </div>
          <p className="mt-2 text-xs text-slate-500">Walk-ins are recorded at the listed price and paid at the venue. Blocked slots can't be booked online.</p>
        </div>
      )}
    </div>
  );
}
