import { useState } from "react";
import { Alert, Spinner } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { DAY_NAMES, inputToMinutes, minutesToInput, type OwnerVenue, useVenueMutation, WEEK_ORDER } from "@/lib/owner";

interface Row {
  dayOfWeek: number;
  closed: boolean;
  opens: string;
  closes: string;
}

function initialRows(venue: OwnerVenue): Row[] {
  return WEEK_ORDER.map((d) => {
    const h = venue.openingHours.find((x) => x.dayOfWeek === d);
    return h ? { dayOfWeek: d, closed: false, opens: minutesToInput(h.opensAt), closes: minutesToInput(h.closesAt) } : { dayOfWeek: d, closed: true, opens: "06:00", closes: "23:00" };
  });
}

export function HoursEditor({ venue }: { venue: OwnerVenue }) {
  const mutate = useVenueMutation(venue.id);
  const [rows, setRows] = useState<Row[]>(() => initialRows(venue));
  const [errors, setErrors] = useState<Record<number, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  function update(day: number, patch: Partial<Row>) {
    setSaved(false);
    setRows((rs) => rs.map((r) => (r.dayOfWeek === day ? { ...r, ...patch } : r)));
  }

  function copyToAll(from: Row) {
    setSaved(false);
    setRows((rs) => rs.map((r) => ({ ...r, closed: from.closed, opens: from.opens, closes: from.closes })));
  }

  async function save() {
    setError(null);
    setSaved(false);
    const errs: Record<number, string> = {};
    const days = rows.map((r) => {
      const opensAt = inputToMinutes(r.opens);
      const closesAt = inputToMinutes(r.closes, true);
      if (!r.closed) {
        if (opensAt === null || closesAt === null) errs[r.dayOfWeek] = "Enter both times";
        else if (closesAt <= opensAt) errs[r.dayOfWeek] = "Closing time must be after opening time";
      }
      return { dayOfWeek: r.dayOfWeek, closed: r.closed, opensAt: opensAt ?? 0, closesAt: closesAt ?? 0 };
    });
    setErrors(errs);
    if (Object.keys(errs).length) return;
    if (days.every((d) => d.closed)) {
      setError("Open the venue on at least one day.");
      return;
    }
    setSaving(true);
    try {
      await mutate(() => api.put<{ venue: OwnerVenue }>(`/owner/venues/${venue.id}/hours`, { days: days.map((d) => (d.closed ? { ...d, opensAt: 0, closesAt: 0 } : d)) }));
      setSaved(true);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <p className="text-sm text-slate-600">
        Slots are offered between opening and closing time. For a venue that stays open until midnight, set closing time to 00:00. Changes don't affect bookings that are already made.
      </p>
      {error && <Alert>{error}</Alert>}
      {saved && <Alert kind="success">Opening hours saved.</Alert>}
      <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
        {rows.map((r) => (
          <div key={r.dayOfWeek} className="flex flex-wrap items-center gap-3 px-4 py-3">
            <span className="w-28 font-semibold text-slate-800">{DAY_NAMES[r.dayOfWeek]}</span>
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" className="h-4 w-4 accent-brand-600" checked={!r.closed} onChange={(e) => update(r.dayOfWeek, { closed: !e.target.checked })} />
              Open
            </label>
            {!r.closed ? (
              <>
                <input type="time" step={900} aria-label={`${DAY_NAMES[r.dayOfWeek]} opening time`} className="input w-auto py-1.5" value={r.opens} onChange={(e) => update(r.dayOfWeek, { opens: e.target.value })} />
                <span className="text-slate-400">to</span>
                <input type="time" step={900} aria-label={`${DAY_NAMES[r.dayOfWeek]} closing time`} className="input w-auto py-1.5" value={r.closes} onChange={(e) => update(r.dayOfWeek, { closes: e.target.value })} />
              </>
            ) : (
              <span className="text-sm text-slate-500">Closed</span>
            )}
            <button type="button" className="ml-auto text-sm font-medium text-brand-700 hover:underline" onClick={() => copyToAll(r)}>
              Copy to all days
            </button>
            {errors[r.dayOfWeek] && <p className="w-full text-xs text-red-600">{errors[r.dayOfWeek]}</p>}
          </div>
        ))}
      </div>
      <button type="button" className="btn-primary" onClick={save} disabled={saving}>
        {saving && <Spinner className="h-4 w-4" />} Save hours
      </button>
    </div>
  );
}
