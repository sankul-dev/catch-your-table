import { useState } from "react";
import { clsx } from "clsx";
import { ArrowLeft, CheckCircle2, Circle, ExternalLink, Send } from "lucide-react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { Alert, EmptyState, PageLoader, Spinner } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { type OwnerVenue, useOwnerVenue, useVenueMutation, VENUE_STATUS, venueProblems } from "@/lib/owner";
import { useTitle } from "@/lib/useTitle";
import { CourtsEditor } from "./CourtsEditor";
import { HoursEditor } from "./HoursEditor";
import { LocationEditor } from "./LocationEditor";
import { OwnerCalendar } from "./OwnerCalendar";
import { OwnerBookingsTable } from "./OwnerBookingsTable";
import { PhotosEditor } from "./PhotosEditor";
import { VenueDetailsForm } from "./VenueDetailsForm";

const TABS = [
  { id: "details", label: "Details" },
  { id: "location", label: "Location" },
  { id: "hours", label: "Hours" },
  { id: "courts", label: "Courts & prices" },
  { id: "photos", label: "Photos" },
  { id: "calendar", label: "Calendar" },
  { id: "bookings", label: "Bookings" },
] as const;
type TabId = (typeof TABS)[number]["id"];

function SubmitPanel({ venue }: { venue: OwnerVenue }) {
  const mutate = useVenueMutation(venue.id);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const problems = venueProblems(venue);
  const steps = [
    { label: "Description of 30+ characters", done: venue.description.trim().length >= 30, tab: "details" },
    { label: "Location on the map", done: venue.latitude !== null && venue.longitude !== null, tab: "location" },
    { label: "Opening hours", done: venue.openingHours.length > 0, tab: "hours" },
    { label: "At least one bookable court", done: venue.courts.some((c) => c.active), tab: "courts" },
    { label: "At least one photo", done: venue.photos.length > 0, tab: "photos" },
  ];

  if (venue.status === "APPROVED" || venue.status === "SUSPENDED") return null;

  async function submit() {
    setError(null);
    setBusy(true);
    try {
      await mutate(() => api.post<{ venue: OwnerVenue }>(`/owner/venues/${venue.id}/submit`));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <aside className="card p-5">
      {venue.status === "PENDING_REVIEW" ? (
        <>
          <h2 className="font-bold text-slate-900">Waiting for review</h2>
          <p className="mt-1 text-sm text-slate-600">We usually review new venues within 2 working days. You can keep editing in the meantime.</p>
        </>
      ) : (
        <>
          <h2 className="font-bold text-slate-900">Go live checklist</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {steps.map((s) => (
              <li key={s.label}>
                <Link to={`?tab=${s.tab}`} replace className="flex items-center gap-2 text-slate-700 hover:text-slate-900">
                  {s.done ? <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-label="Done" /> : <Circle className="h-4 w-4 text-slate-300" aria-label="To do" />}
                  {s.label}
                </Link>
              </li>
            ))}
          </ul>
          {error && (
            <div className="mt-3">
              <Alert>{error}</Alert>
            </div>
          )}
          <button type="button" className="btn-primary mt-4 w-full" disabled={busy || problems.length > 0} onClick={submit}>
            {busy ? <Spinner className="h-4 w-4" /> : <Send className="h-4 w-4" aria-hidden="true" />} Submit for review
          </button>
          {problems.length > 0 && <p className="mt-2 text-xs text-slate-500">Finish the checklist to submit.</p>}
        </>
      )}
    </aside>
  );
}

export default function VenueEditorPage() {
  const { id = "" } = useParams();
  const [params, setParams] = useSearchParams();
  const venue = useOwnerVenue(id);
  const mutate = useVenueMutation(id);
  const tab: TabId = TABS.some((t) => t.id === params.get("tab")) ? (params.get("tab") as TabId) : "details";
  useTitle(venue.data ? `Manage ${venue.data.name}` : "Manage venue");

  if (venue.isPending) return <PageLoader />;
  if (venue.isError)
    return (
      <div className="container-page py-16">
        <EmptyState title="Couldn't open this venue" action={<Link to="/owner" className="btn-primary">Back to dashboard</Link>}>
          {errorMessage(venue.error)}
        </EmptyState>
      </div>
    );

  const v = venue.data;
  const status = VENUE_STATUS[v.status];

  return (
    <div className="container-page py-10">
      <Link to="/owner" className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Venue dashboard
      </Link>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">{v.name}</h1>
        <span className={clsx("rounded-full px-2.5 py-0.5 text-xs font-semibold", status.className)}>{status.label}</span>
        <Link to={`/venues/${v.slug}`} className="ml-auto inline-flex items-center gap-1.5 text-sm font-medium text-brand-700 hover:underline">
          {v.status === "APPROVED" ? "View public page" : "Preview"} <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>
      <p className="mt-1 text-slate-600">
        {v.addressLine}, {v.city}
      </p>
      {v.status === "REJECTED" && v.rejectionReason && (
        <div className="mt-4">
          <Alert>
            <strong>Changes needed:</strong> {v.rejectionReason} Fix this, then submit again.
          </Alert>
        </div>
      )}
      {v.status === "SUSPENDED" && (
        <div className="mt-4">
          <Alert>This venue is suspended and hidden from players. Contact support to restore it.</Alert>
        </div>
      )}

      <div className="mt-6 overflow-x-auto overflow-y-hidden border-b border-slate-200">
        <nav className="-mb-px flex min-w-max gap-1" aria-label="Venue sections">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setParams({ tab: t.id }, { replace: true })}
              aria-current={tab === t.id ? "page" : undefined}
              className={clsx(
                "border-b-2 px-4 py-2.5 text-sm font-semibold transition",
                tab === t.id ? "border-brand-600 text-brand-700" : "border-transparent text-slate-500 hover:text-slate-800",
              )}
            >
              {t.label}
            </button>
          ))}
        </nav>
      </div>

      <div className={clsx("mt-6", tab !== "calendar" && tab !== "bookings" && "grid gap-6 lg:grid-cols-[1fr_300px]")}>
        <div className={tab === "calendar" || tab === "bookings" ? "" : "card p-5 sm:p-6"}>
          {tab === "details" && (
            <VenueDetailsForm
              key={v.id}
              venue={v}
              submitLabel="Save details"
              onSave={async (data) => {
                await mutate(() => api.patch<{ venue: OwnerVenue }>(`/owner/venues/${v.id}`, data));
              }}
            />
          )}
          {tab === "location" && <LocationEditor venue={v} />}
          {tab === "hours" && <HoursEditor venue={v} />}
          {tab === "courts" && <CourtsEditor venue={v} />}
          {tab === "photos" && <PhotosEditor venue={v} />}
          {tab === "calendar" && <OwnerCalendar venue={v} />}
          {tab === "bookings" && <OwnerBookingsTable venueId={v.id} />}
        </div>
        {tab !== "calendar" && tab !== "bookings" && (
          <div>
            <SubmitPanel venue={v} />
          </div>
        )}
      </div>
    </div>
  );
}
