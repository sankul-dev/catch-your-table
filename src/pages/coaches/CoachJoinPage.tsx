import { useState, type FormEvent } from "react";
import { clsx } from "clsx";
import { ExternalLink, Inbox } from "lucide-react";
import { Link } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Alert, EmptyState, Field, PageLoader, Spinner, TextArea } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { formatDate, formatTime } from "@/lib/format";
import { type MyCoachProfile, REQUEST_STATUS, useCoachInbox, useMyCoachProfile } from "@/lib/games";
import { useSports } from "@/lib/sports";
import { useTitle } from "@/lib/useTitle";
import { formValues, useZodForm } from "@/lib/useZodForm";
import { coachProfileSchema } from "../../../shared/schemas";
import type { CoachRequestView } from "../../../shared/types";

function ProfileForm({ profile }: { profile: MyCoachProfile | null }) {
  const qc = useQueryClient();
  const { data: sports } = useSports();
  const { fieldErrors: e, formError, submitting, submit } = useZodForm(coachProfileSchema);
  const [saved, setSaved] = useState<string | null>(null);

  async function onSubmit(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    setSaved(null);
    const form = ev.currentTarget;
    const v = formValues(form);
    const raw = {
      ...v,
      sports: new FormData(form).getAll("sports").map(String),
      certifications: (v.certifications ?? "")
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean),
    };
    await submit(raw, async (data) => {
      const res = await api.put<{ created: boolean }>("/coaches/me/profile", data);
      await qc.invalidateQueries({ queryKey: ["coach"] });
      setSaved(res.created ? "Profile created. We'll review it within 2 working days and email you when it's live." : "Profile saved.");
    });
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5" onChange={() => setSaved(null)}>
      {formError && <Alert>{formError}</Alert>}
      {saved && <Alert kind="success">{saved}</Alert>}
      <Field label="Headline" name="headline" maxLength={100} defaultValue={profile?.headline} placeholder="Tennis coach for beginners and juniors" error={e.headline} />
      <TextArea
        label="About you"
        name="bio"
        maxLength={2000}
        defaultValue={profile?.bio}
        placeholder="Your coaching style, who you train, where you coach and what players can expect."
        error={e.bio}
      />
      <fieldset>
        <legend className="label">Sports you coach (up to 5)</legend>
        <div className="mt-1 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {sports?.map((s) => (
            <label key={s.slug} className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm hover:bg-slate-50">
              <input type="checkbox" name="sports" value={s.slug} defaultChecked={profile?.sports.includes(s.slug)} className="h-4 w-4 accent-brand-600" />
              {s.name}
            </label>
          ))}
        </div>
        {e.sports && <p className="mt-1.5 text-xs text-red-600">{e.sports}</p>}
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="City" name="city" maxLength={60} defaultValue={profile?.city ?? "Pune"} error={e.city} />
        <Field label="Rate per hour (₹)" name="hourlyRate" type="number" min={0} defaultValue={profile ? profile.hourlyRatePaise / 100 : ""} error={e.hourlyRate} hint="Use 0 to show “Rate on request”." />
        <Field label="Years of coaching" name="experienceYears" type="number" min={0} max={60} defaultValue={profile?.experienceYears ?? 0} error={e.experienceYears} />
      </div>
      <TextArea
        label="Certifications (optional, one per line)"
        name="certifications"
        defaultValue={profile?.certifications.join("\n")}
        error={e.certifications}
        hint="Only list certificates you hold. Players may ask to see them."
      />
      <Field label="Profile photo URL (optional)" name="photoUrl" type="url" placeholder="https://…" defaultValue={profile?.photoUrl ?? ""} error={e.photoUrl} />
      <button type="submit" className="btn-primary" disabled={submitting}>
        {submitting && <Spinner className="h-4 w-4" />} {profile ? "Save profile" : "Create profile"}
      </button>
    </form>
  );
}

function RequestItem({ r }: { r: CoachRequestView }) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function answer(status: "ACCEPTED" | "DECLINED") {
    setBusy(true);
    setError(null);
    try {
      await api.patch(`/coaches/requests/${r.id}`, { status });
      await qc.invalidateQueries({ queryKey: ["coach", "inbox"] });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className="card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-semibold text-slate-900">{r.player.name}</p>
        <span className={clsx("rounded-full px-2 py-0.5 text-xs font-semibold", REQUEST_STATUS[r.status].className)}>{REQUEST_STATUS[r.status].label}</span>
      </div>
      <p className="mt-1 text-xs text-slate-500">
        Received {formatDate(r.createdAt)}
        {r.preferredAt && ` · Prefers ${formatDate(r.preferredAt, { weekday: "short", day: "numeric", month: "short" })}, ${formatTime(r.preferredAt)}`}
      </p>
      <p className="mt-2 whitespace-pre-line text-sm text-slate-700">{r.message}</p>
      {r.status === "ACCEPTED" && (
        <p className="mt-2 text-sm text-slate-700">
          Contact:{" "}
          {r.player.phone && (
            <a className="text-brand-700 hover:underline" href={`tel:${r.player.phone}`}>
              {r.player.phone}
            </a>
          )}
          {r.player.phone && r.player.email && " · "}
          {r.player.email && (
            <a className="text-brand-700 hover:underline" href={`mailto:${r.player.email}`}>
              {r.player.email}
            </a>
          )}
        </p>
      )}
      {error && (
        <div className="mt-2">
          <Alert>{error}</Alert>
        </div>
      )}
      {r.status === "PENDING" && (
        <div className="mt-3 flex gap-2">
          <button type="button" className="btn-primary py-1.5 text-sm" disabled={busy} onClick={() => void answer("ACCEPTED")}>
            {busy && <Spinner className="h-4 w-4" />} Accept
          </button>
          <button type="button" className="btn-secondary py-1.5 text-sm" disabled={busy} onClick={() => void answer("DECLINED")}>
            Decline
          </button>
        </div>
      )}
      {r.status === "PENDING" && <p className="mt-2 text-xs text-slate-500">Accepting shares your email and phone with this player, and theirs with you.</p>}
    </li>
  );
}

export default function CoachJoinPage() {
  useTitle("Coach dashboard");
  const profile = useMyCoachProfile(true);
  const inbox = useCoachInbox(!!profile.data);

  if (profile.isPending) return <PageLoader />;
  if (profile.isError)
    return (
      <div className="container-page py-16">
        <EmptyState title="Couldn't load your coach profile">{errorMessage(profile.error)}</EmptyState>
      </div>
    );

  const p = profile.data;
  return (
    <div className="container-page py-10">
      <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">{p ? "Coach dashboard" : "Coach on Catch Your Table"}</h1>
      <p className="mt-2 max-w-2xl text-slate-600">
        {p
          ? "Keep your profile up to date and reply to players who want to train with you."
          : "Create a free profile so players in your city can find you and send coaching requests. You agree on sessions and fees directly with players."}
      </p>
      {p && (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          {p.approved ? <Alert kind="success">Your profile is live.</Alert> : <Alert kind="info">Your profile is waiting for review. We'll email you when it's live.</Alert>}
          <Link to={`/coaches/${p.slug}`} className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-700 hover:underline">
            View your profile <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      )}
      <div className={clsx("mt-8 grid gap-6", p && "lg:grid-cols-[1fr_400px]")}>
        <div className="card p-6 sm:p-8">
          <ProfileForm profile={p} />
        </div>
        {p && (
          <section aria-labelledby="req-h">
            <h2 id="req-h" className="text-lg font-bold text-slate-900">
              Requests
            </h2>
            <div className="mt-3">
              {inbox.isPending ? (
                <PageLoader />
              ) : inbox.isError ? (
                <Alert>{errorMessage(inbox.error)}</Alert>
              ) : inbox.data.length === 0 ? (
                <EmptyState icon={<Inbox className="h-6 w-6" />} title="No requests yet">
                  {p.approved ? "Share your profile link with players to get your first request." : "Requests can come in once your profile is live."}
                </EmptyState>
              ) : (
                <ul className="space-y-3">
                  {inbox.data.map((r) => (
                    <RequestItem key={r.id} r={r} />
                  ))}
                </ul>
              )}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
