import { clsx } from "clsx";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useMemo } from "react";
import { Alert, Spinner } from "@/components/ui";
import { errorMessage } from "@/lib/api";
import { formatDate, formatPaise, minutesToLabel } from "@/lib/format";
import { addDaysStr, useAvailability } from "@/lib/venues";
import type { CourtAvailability, SlotView, VenueDetail } from "../../../shared/types";

export interface SelectedSlot {
  courtId: string;
  courtName: string;
  start: string;
  end: string;
  startMinute: number;
  endMinute: number;
  pricePaise: number;
}

export const MAX_SLOTS_PER_BOOKING = 8;

function DateStrip({ value, onChange, today, days }: { value: string; onChange: (d: string) => void; today: string; days: number }) {
  const dates = useMemo(() => Array.from({ length: days + 1 }, (_, i) => addDaysStr(today, i)), [today, days]);
  const idx = Math.max(0, dates.indexOf(value));
  const windowStart = Math.min(Math.max(0, idx - 3), Math.max(0, dates.length - 7));
  const visible = dates.slice(windowStart, windowStart + 7);
  return (
    <div className="flex items-center gap-2">
      <button type="button" className="btn-ghost p-2" disabled={idx === 0} onClick={() => onChange(dates[idx - 1]!)} aria-label="Previous day">
        <ChevronLeft className="h-5 w-5" />
      </button>
      <div className="grid flex-1 grid-cols-7 gap-1.5" role="tablist" aria-label="Choose a date">
        {visible.map((d) => {
          const dt = new Date(`${d}T12:00:00+05:30`);
          const active = d === value;
          return (
            <button
              key={d}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onChange(d)}
              className={clsx("rounded-xl border px-1 py-2 text-center transition", active ? "border-brand-700 bg-brand-700 text-white" : "border-slate-200 bg-white hover:border-brand-400")}
            >
              <span className="block text-[11px] font-medium uppercase opacity-80">{d === today ? "Today" : formatDate(dt, { weekday: "short" })}</span>
              <span className="block text-lg leading-tight font-bold">{formatDate(dt, { day: "numeric" })}</span>
              <span className="block text-[11px] opacity-80">{formatDate(dt, { month: "short" })}</span>
            </button>
          );
        })}
      </div>
      <button type="button" className="btn-ghost p-2" disabled={idx >= dates.length - 1} onClick={() => onChange(dates[idx + 1]!)} aria-label="Next day">
        <ChevronRight className="h-5 w-5" />
      </button>
    </div>
  );
}

function slotLabel(s: SlotView) {
  return `${minutesToLabel(s.startMinute)} – ${minutesToLabel(s.endMinute)}`;
}

export function SlotPicker({
  venue,
  date,
  onDateChange,
  sport,
  onSportChange,
  selected,
  onToggle,
}: {
  venue: VenueDetail;
  date: string;
  onDateChange: (d: string) => void;
  sport: string;
  onSportChange: (s: string) => void;
  selected: SelectedSlot[];
  onToggle: (slot: SelectedSlot) => void;
}) {
  const availability = useAvailability(venue.slug, date);
  const courts: CourtAvailability[] = (availability.data ?? []).filter((c) => !sport || c.sport.slug === sport);
  const isSelected = (courtId: string, start: string) => selected.some((s) => s.courtId === courtId && s.start === start);
  const anyOpen = courts.some((c) => c.slots.length > 0);

  return (
    <div className="space-y-5">
      <DateStrip value={date} onChange={onDateChange} today={venue.today} days={venue.bookingWindowDays} />
      {venue.sports.length > 1 && (
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by sport">
          {[{ slug: "", name: "All sports" }, ...venue.sports].map((s) => (
            <button
              key={s.slug}
              type="button"
              aria-pressed={sport === s.slug}
              onClick={() => onSportChange(s.slug)}
              className={clsx("rounded-full border px-3.5 py-1.5 text-sm font-medium", sport === s.slug ? "border-brand-700 bg-brand-50 text-brand-800" : "border-slate-300 text-slate-700 hover:border-slate-400")}
            >
              {s.name}
            </button>
          ))}
        </div>
      )}
      <div className="flex flex-wrap gap-4 text-xs text-slate-600" aria-hidden="true">
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded border border-slate-300 bg-white" /> Available
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded bg-brand-700" /> Selected
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded bg-slate-200" /> Booked or unavailable
        </span>
      </div>

      {availability.isPending ? (
        <div className="flex items-center gap-2 py-10 text-slate-500">
          <Spinner /> Checking live availability…
        </div>
      ) : availability.isError ? (
        <Alert>{errorMessage(availability.error)}</Alert>
      ) : !anyOpen ? (
        <Alert kind="info">The venue is closed on {formatDate(`${date}T12:00:00+05:30`, { weekday: "long", day: "numeric", month: "long" })}. Try another date.</Alert>
      ) : (
        <div className="space-y-6">
          {courts.map((court) => (
            <section key={court.courtId} aria-label={`${court.name} slots`}>
              <h3 className="mb-2 flex items-baseline gap-2 font-semibold text-slate-900">
                {court.name}
                <span className="text-xs font-normal text-slate-500">
                  {court.sport.name} · {court.slotMinutes} min
                </span>
              </h3>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
                {court.slots.map((s) => {
                  const chosen = isSelected(court.courtId, s.start);
                  const disabled = s.status !== "available";
                  const full = !chosen && selected.length >= MAX_SLOTS_PER_BOOKING;
                  return (
                    <button
                      key={s.start}
                      type="button"
                      disabled={disabled || full}
                      aria-pressed={chosen}
                      title={disabled ? (s.status === "past" ? "This slot has passed" : "Already booked") : full ? `Up to ${MAX_SLOTS_PER_BOOKING} slots per booking` : undefined}
                      onClick={() =>
                        onToggle({ courtId: court.courtId, courtName: court.name, start: s.start, end: s.end, startMinute: s.startMinute, endMinute: s.endMinute, pricePaise: s.pricePaise })
                      }
                      className={clsx(
                        "rounded-xl border px-2 py-2 text-left text-xs transition",
                        chosen && "border-brand-700 bg-brand-700 text-white shadow",
                        !chosen && !disabled && "border-slate-300 bg-white hover:border-brand-500 hover:bg-brand-50",
                        disabled && "cursor-not-allowed border-transparent bg-slate-100 text-slate-400 line-through",
                        full && !disabled && "cursor-not-allowed opacity-50",
                      )}
                    >
                      <span className="block font-semibold">{slotLabel(s)}</span>
                      <span className={clsx("block", chosen ? "text-brand-100" : "text-slate-500")}>
                        {disabled ? (s.status === "past" ? "Passed" : "Booked") : formatPaise(s.pricePaise)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
