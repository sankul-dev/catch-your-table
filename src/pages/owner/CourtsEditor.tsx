import { useState, type FormEvent } from "react";
import { Pencil, Plus, Tag, Trash2, X } from "lucide-react";
import { courtSchema, SLOT_LENGTHS } from "../../../shared/schemas";
import { Alert, EmptyState, Field, Select, Spinner } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { formatPaise, minutesToLabel } from "@/lib/format";
import { DAY_NAMES, inputToMinutes, minutesToInput, type OwnerVenue, useVenueMutation, WEEK_ORDER } from "@/lib/owner";
import { useSports } from "@/lib/sports";
import { formValues, useZodForm } from "@/lib/useZodForm";

type Court = OwnerVenue["courts"][number];

function CourtForm({ court, onSave, onCancel, submitLabel }: { court?: Court; onSave: (data: ReturnType<typeof courtSchema.parse>) => Promise<void>; onCancel?: () => void; submitLabel: string }) {
  const sports = useSports();
  const { fieldErrors: e, formError, submitting, submit } = useZodForm(courtSchema);

  async function onSubmit(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const form = ev.currentTarget;
    const v = formValues(form);
    await submit({ ...v, active: v.active === "on" }, async (data) => {
      await onSave(data);
      if (!court) form.reset();
    });
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {formError && <Alert>{formError}</Alert>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Court name" name="name" defaultValue={court?.name} placeholder="Court 1" maxLength={60} error={e.name} />
        <Select label="Sport" name="sportSlug" defaultValue={court?.sport.slug ?? ""} error={e.sportSlug}>
          <option value="" disabled>
            Choose a sport
          </option>
          {sports.data?.map((s) => (
            <option key={s.slug} value={s.slug}>
              {s.name}
            </option>
          ))}
        </Select>
        <Select label="Slot length" name="slotMinutes" defaultValue={court?.slotMinutes ?? 60} error={e.slotMinutes}>
          {SLOT_LENGTHS.map((m) => (
            <option key={m} value={m}>
              {m < 60 ? `${m} minutes` : m === 60 ? "1 hour" : `${m / 60} hours`}
            </option>
          ))}
        </Select>
        <Field
          label="Standard price per slot (₹)"
          name="basePrice"
          type="number"
          min={0}
          step="1"
          inputMode="decimal"
          defaultValue={court ? court.basePricePaise / 100 : ""}
          error={e.basePrice}
          hint="Add peak or weekend prices below once the court is saved."
        />
      </div>
      <label className="flex items-center gap-2 text-sm text-slate-700">
        <input type="checkbox" name="active" defaultChecked={court?.active ?? true} className="h-4 w-4 accent-brand-600" />
        Available for booking
      </label>
      <div className="flex gap-2">
        <button type="submit" className="btn-primary" disabled={submitting}>
          {submitting && <Spinner className="h-4 w-4" />} {submitLabel}
        </button>
        {onCancel && (
          <button type="button" className="btn-ghost" onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}

interface RuleRow {
  key: number;
  day: string; // "" = every day
  start: string;
  end: string;
  price: string;
}

let ruleKey = 0;

function PricingEditor({ court, venueId, onDone }: { court: Court; venueId: string; onDone: () => void }) {
  const mutate = useVenueMutation(venueId);
  const [rows, setRows] = useState<RuleRow[]>(() =>
    court.pricingRules.map((r) => ({ key: ++ruleKey, day: r.dayOfWeek === null ? "" : String(r.dayOfWeek), start: minutesToInput(r.startMinute), end: minutesToInput(r.endMinute), price: String(r.pricePaise / 100) })),
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function update(key: number, patch: Partial<RuleRow>) {
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  }

  async function save() {
    setError(null);
    const rules: { dayOfWeek: number | null; startMinute: number; endMinute: number; price: number }[] = [];
    for (const [i, r] of rows.entries()) {
      const startMinute = inputToMinutes(r.start);
      const endMinute = inputToMinutes(r.end, true);
      const price = Number(r.price);
      if (startMinute === null || endMinute === null) return setError(`Row ${i + 1}: enter a start and end time.`);
      if (endMinute <= startMinute) return setError(`Row ${i + 1}: the end time must be after the start time.`);
      if (r.price.trim() === "" || !Number.isFinite(price) || price < 0) return setError(`Row ${i + 1}: enter a valid price.`);
      rules.push({ dayOfWeek: r.day === "" ? null : Number(r.day), startMinute, endMinute, price });
    }
    setSaving(true);
    try {
      await mutate(() => api.put<{ venue: OwnerVenue }>(`/owner/courts/${court.id}/pricing`, { rules }));
      onDone();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mt-4 space-y-3 rounded-xl bg-slate-50 p-4">
      <p className="text-sm text-slate-600">
        Special prices override the standard price for slots that start in the window. A rule for a specific day beats an every-day rule. Use 00:00 as the end time for midnight.
      </p>
      {error && <Alert>{error}</Alert>}
      {rows.length === 0 && <p className="text-sm text-slate-500">No special prices yet.</p>}
      {rows.map((r, i) => (
        <div key={r.key} className="flex flex-wrap items-center gap-2">
          <select aria-label={`Rule ${i + 1} day`} className="input w-auto py-1.5" value={r.day} onChange={(e) => update(r.key, { day: e.target.value })}>
            <option value="">Every day</option>
            {WEEK_ORDER.map((d) => (
              <option key={d} value={d}>
                {DAY_NAMES[d]}
              </option>
            ))}
          </select>
          <input type="time" step={900} aria-label={`Rule ${i + 1} from`} className="input w-auto py-1.5" value={r.start} onChange={(e) => update(r.key, { start: e.target.value })} />
          <span className="text-slate-400">to</span>
          <input type="time" step={900} aria-label={`Rule ${i + 1} to`} className="input w-auto py-1.5" value={r.end} onChange={(e) => update(r.key, { end: e.target.value })} />
          <div className="flex items-center gap-1">
            <span className="text-slate-500">₹</span>
            <input type="number" min={0} aria-label={`Rule ${i + 1} price`} className="input w-28 py-1.5" value={r.price} onChange={(e) => update(r.key, { price: e.target.value })} />
          </div>
          <button type="button" className="btn-ghost p-2" aria-label={`Remove rule ${i + 1}`} onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}>
            <X className="h-4 w-4" />
          </button>
        </div>
      ))}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="btn-secondary"
          disabled={rows.length >= 30}
          onClick={() => setRows((rs) => [...rs, { key: ++ruleKey, day: "", start: "17:00", end: "22:00", price: String(court.basePricePaise / 100) }])}
        >
          <Plus className="h-4 w-4" aria-hidden="true" /> Add special price
        </button>
        <button type="button" className="btn-primary" onClick={save} disabled={saving}>
          {saving && <Spinner className="h-4 w-4" />} Save prices
        </button>
        <button type="button" className="btn-ghost" onClick={onDone}>
          Close
        </button>
      </div>
    </div>
  );
}

function CourtRow({ court, venueId }: { court: Court; venueId: string }) {
  const mutate = useVenueMutation(venueId);
  const [mode, setMode] = useState<"view" | "edit" | "pricing">("view");
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);

  async function remove() {
    if (!window.confirm(`Remove ${court.name}? Courts with past bookings are hidden instead of deleted.`)) return;
    setError(null);
    setRemoving(true);
    try {
      await mutate(() => api.del<{ venue: OwnerVenue }>(`/owner/courts/${court.id}`));
    } catch (err) {
      setError(errorMessage(err));
      setRemoving(false);
    }
  }

  return (
    <li className="card p-5">
      {mode === "edit" ? (
        <CourtForm
          court={court}
          submitLabel="Save court"
          onCancel={() => setMode("view")}
          onSave={async (data) => {
            await mutate(() => api.patch<{ venue: OwnerVenue }>(`/owner/courts/${court.id}`, { ...data, basePrice: data.basePrice / 100 }));
            setMode("view");
          }}
        />
      ) : (
        <>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="font-bold text-slate-900">
                {court.name}{" "}
                {!court.active && <span className="ml-1 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">Not bookable</span>}
              </h3>
              <p className="text-sm text-slate-600">
                {court.sport.name} · {court.slotMinutes}-minute slots · {formatPaise(court.basePricePaise)} per slot
              </p>
              {court.pricingRules.length > 0 && (
                <ul className="mt-2 space-y-0.5 text-xs text-slate-500">
                  {court.pricingRules.map((r) => (
                    <li key={r.id}>
                      {r.dayOfWeek === null ? "Every day" : DAY_NAMES[r.dayOfWeek]}, {minutesToLabel(r.startMinute)} to {minutesToLabel(r.endMinute)}: {formatPaise(r.pricePaise)}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="flex gap-1">
              <button type="button" className="btn-ghost px-3 py-1.5 text-sm" onClick={() => setMode(mode === "pricing" ? "view" : "pricing")}>
                <Tag className="h-4 w-4" aria-hidden="true" /> Prices
              </button>
              <button type="button" className="btn-ghost px-3 py-1.5 text-sm" onClick={() => setMode("edit")}>
                <Pencil className="h-4 w-4" aria-hidden="true" /> Edit
              </button>
              <button type="button" className="btn-ghost px-3 py-1.5 text-sm text-red-600" onClick={remove} disabled={removing}>
                {removing ? <Spinner className="h-4 w-4" /> : <Trash2 className="h-4 w-4" aria-hidden="true" />} Remove
              </button>
            </div>
          </div>
          {error && (
            <div className="mt-3">
              <Alert>{error}</Alert>
            </div>
          )}
          {mode === "pricing" && <PricingEditor court={court} venueId={venueId} onDone={() => setMode("view")} />}
        </>
      )}
    </li>
  );
}

export function CourtsEditor({ venue }: { venue: OwnerVenue }) {
  const mutate = useVenueMutation(venue.id);
  const [adding, setAdding] = useState(venue.courts.length === 0);

  return (
    <div className="space-y-5">
      {venue.courts.length === 0 && !adding ? (
        <EmptyState title="No courts yet">Add each court, pitch or table players can book.</EmptyState>
      ) : (
        <ul className="space-y-4">
          {venue.courts.map((c) => (
            <CourtRow key={c.id} court={c} venueId={venue.id} />
          ))}
        </ul>
      )}
      {adding ? (
        <div className="card p-5">
          <h3 className="mb-4 font-bold text-slate-900">Add a court</h3>
          <CourtForm
            submitLabel="Add court"
            onCancel={venue.courts.length ? () => setAdding(false) : undefined}
            onSave={async (data) => {
              await mutate(() => api.post<{ venue: OwnerVenue }>(`/owner/venues/${venue.id}/courts`, { ...data, basePrice: data.basePrice / 100 }));
              setAdding(false);
            }}
          />
        </div>
      ) : (
        <button type="button" className="btn-secondary" onClick={() => setAdding(true)}>
          <Plus className="h-4 w-4" aria-hidden="true" /> Add a court
        </button>
      )}
    </div>
  );
}
