import { useState, type FormEvent } from "react";
import { AMENITIES, INDIAN_STATES, venueSchema } from "../../../shared/schemas";
import { Alert, Field, Select, Spinner, TextArea } from "@/components/ui";
import { formValues, useZodForm } from "@/lib/useZodForm";
import type { OwnerVenue } from "@/lib/owner";

export type VenueFormData = ReturnType<typeof venueSchema.parse>;

export function VenueDetailsForm({
  venue,
  submitLabel,
  onSave,
}: {
  venue?: OwnerVenue;
  submitLabel: string;
  onSave: (data: VenueFormData) => Promise<void>;
}) {
  const { fieldErrors: e, formError, submitting, submit } = useZodForm(venueSchema);
  const [saved, setSaved] = useState(false);

  async function onSubmit(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    setSaved(false);
    const form = ev.currentTarget;
    const raw = {
      ...formValues(form),
      amenities: new FormData(form).getAll("amenities").map(String),
      // Location is edited on its own tab; keep whatever is saved.
      latitude: venue?.latitude ?? null,
      longitude: venue?.longitude ?? null,
    };
    await submit(raw, async (data) => {
      await onSave(data);
      setSaved(true);
    });
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-8" onChange={() => setSaved(false)}>
      {formError && <Alert>{formError}</Alert>}
      {saved && <Alert kind="success">Details saved.</Alert>}

      <fieldset className="space-y-4">
        <legend className="text-base font-bold text-slate-900">About the venue</legend>
        <Field label="Venue name" name="name" defaultValue={venue?.name} error={e.name} maxLength={100} required autoComplete="organization" />
        <TextArea
          label="Description"
          name="description"
          defaultValue={venue?.description}
          error={e.description}
          maxLength={3000}
          hint="What makes your venue great? Surfaces, lighting, nearby landmarks. At least 30 characters before you submit."
        />
        <Field label="Contact phone (optional)" name="phone" type="tel" defaultValue={venue?.phone ?? ""} error={e.phone} autoComplete="tel" hint="Shown to players with confirmed bookings." />
      </fieldset>

      <fieldset className="space-y-4">
        <legend className="text-base font-bold text-slate-900">Address</legend>
        <Field label="Street address" name="addressLine" defaultValue={venue?.addressLine} error={e.addressLine} maxLength={200} required autoComplete="street-address" />
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="City" name="city" defaultValue={venue?.city} error={e.city} maxLength={60} required autoComplete="address-level2" />
          <Select label="State" name="state" defaultValue={venue?.state ?? "Maharashtra"} error={e.state}>
            {INDIAN_STATES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </Select>
          <Field label="PIN code" name="pincode" inputMode="numeric" maxLength={6} defaultValue={venue?.pincode} error={e.pincode} required autoComplete="postal-code" />
        </div>
      </fieldset>

      <fieldset>
        <legend className="text-base font-bold text-slate-900">Amenities</legend>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {AMENITIES.map((a) => (
            <label key={a} className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm hover:bg-slate-50">
              <input type="checkbox" name="amenities" value={a} defaultChecked={venue?.amenities.includes(a)} className="h-4 w-4 accent-brand-600" />
              {a}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="space-y-4">
        <legend className="text-base font-bold text-slate-900">Rules and cancellation</legend>
        <TextArea label="House rules (optional)" name="rules" defaultValue={venue?.rules} error={e.rules} maxLength={2000} hint="For example: non-marking shoes only, arrive 10 minutes early." />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Free cancellation up to (hours before start)"
            name="freeCancellationHours"
            type="number"
            min={0}
            max={168}
            defaultValue={venue?.freeCancellationHours ?? 24}
            error={e.freeCancellationHours}
            hint="Players get a full refund if they cancel at least this long before the slot."
          />
          <Field
            label="Refund for later cancellations (%)"
            name="lateCancelRefundPct"
            type="number"
            min={0}
            max={100}
            defaultValue={venue?.lateCancelRefundPct ?? 0}
            error={e.lateCancelRefundPct}
            hint="Applies after the free window closes and before the slot starts."
          />
        </div>
      </fieldset>

      <button type="submit" className="btn-primary" disabled={submitting}>
        {submitting && <Spinner className="h-4 w-4" />} {submitLabel}
      </button>
    </form>
  );
}
