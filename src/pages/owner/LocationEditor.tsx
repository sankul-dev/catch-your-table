import { lazy, Suspense, useState } from "react";
import { MapPin } from "lucide-react";
import { Alert, Field, Spinner } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { type OwnerVenue, useVenueMutation, venueToInput } from "@/lib/owner";

const LocationPicker = lazy(() => import("@/components/Map").then((m) => ({ default: m.LocationPicker })));

export function LocationEditor({ venue }: { venue: OwnerVenue }) {
  const mutate = useVenueMutation(venue.id);
  const [lat, setLat] = useState<number | null>(venue.latitude);
  const [lng, setLng] = useState<number | null>(venue.longitude);
  const [latText, setLatText] = useState(venue.latitude?.toString() ?? "");
  const [lngText, setLngText] = useState(venue.longitude?.toString() ?? "");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [locating, setLocating] = useState(false);

  function setPoint(a: number, b: number) {
    setLat(a);
    setLng(b);
    setLatText(String(a));
    setLngText(String(b));
    setSaved(false);
  }

  function typed(which: "lat" | "lng", value: string) {
    setSaved(false);
    if (which === "lat") setLatText(value);
    else setLngText(value);
    const n = Number(value);
    const ok = value.trim() !== "" && Number.isFinite(n) && (which === "lat" ? Math.abs(n) <= 90 : Math.abs(n) <= 180);
    if (which === "lat") setLat(ok ? n : null);
    else setLng(ok ? n : null);
  }

  function useMyLocation() {
    if (!navigator.geolocation) {
      setError("Your browser can't share its location. Click the map instead.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        setError(null);
        setPoint(Number(pos.coords.latitude.toFixed(6)), Number(pos.coords.longitude.toFixed(6)));
      },
      () => {
        setLocating(false);
        setError("We couldn't get your location. Allow location access, or click the map instead.");
      },
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  }

  async function save() {
    setError(null);
    setSaved(false);
    if (lat === null || lng === null) {
      setError("Click the map or enter a valid latitude and longitude first.");
      return;
    }
    setSaving(true);
    try {
      await mutate(() => api.patch<{ venue: OwnerVenue }>(`/owner/venues/${venue.id}`, { ...venueToInput(venue), latitude: lat, longitude: lng }));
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
        Click the map where your venue's entrance is, or drag the pin. Players use this to find you and get directions.
      </p>
      {error && <Alert>{error}</Alert>}
      {saved && <Alert kind="success">Location saved.</Alert>}
      <div className="overflow-hidden rounded-xl border border-slate-200">
        <Suspense fallback={<div className="flex h-80 items-center justify-center text-slate-500"><Spinner /></div>}>
          <LocationPicker lat={lat} lng={lng} onChange={setPoint} className="h-80 w-full" />
        </Suspense>
      </div>
      <div className="grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <Field label="Latitude" inputMode="decimal" value={latText} onChange={(e) => typed("lat", e.target.value)} placeholder="18.5204" />
        <Field label="Longitude" inputMode="decimal" value={lngText} onChange={(e) => typed("lng", e.target.value)} placeholder="73.8567" />
        <button type="button" className="btn-secondary" onClick={useMyLocation} disabled={locating}>
          {locating ? <Spinner className="h-4 w-4" /> : <MapPin className="h-4 w-4" aria-hidden="true" />} Use my location
        </button>
      </div>
      <button type="button" className="btn-primary" onClick={save} disabled={saving}>
        {saving && <Spinner className="h-4 w-4" />} Save location
      </button>
    </div>
  );
}
