import { useState, type FormEvent } from "react";
import { ArrowLeft, Award, Briefcase, MapPin } from "lucide-react";
import { Link, useLocation, useParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Alert, EmptyState, Field, PageLoader, Spinner, TextArea } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatPaise } from "@/lib/format";
import { useCoach } from "@/lib/games";
import { useTitle } from "@/lib/useTitle";
import { formValues, useZodForm } from "@/lib/useZodForm";
import { coachRequestSchema } from "../../../shared/schemas";
import { CoachAvatar } from "./CoachesPage";

function RequestForm({ slug, name }: { slug: string; name: string }) {
  const { user } = useAuth();
  const location = useLocation();
  const qc = useQueryClient();
  const { fieldErrors: e, formError, submitting, submit } = useZodForm(coachRequestSchema);
  const [sent, setSent] = useState(false);

  if (!user)
    return (
      <Link to={`/login?next=${encodeURIComponent(location.pathname)}`} className="btn-primary w-full">
        Sign in to contact {name.split(" ")[0]}
      </Link>
    );
  if (sent)
    return (
      <Alert kind="success">
        Request sent. {name.split(" ")[0]} will reply by email, and you can see the status on the <Link to="/coaches" className="font-semibold underline">coaches page</Link>.
      </Alert>
    );

  async function onSubmit(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const v = formValues(ev.currentTarget);
    // datetime-local has no time zone. Coaches are in India, so read it as India time.
    const preferredAt = v.preferredAt ? `${v.preferredAt}:00+05:30` : "";
    await submit({ message: v.message, preferredAt }, async (data) => {
      await api.post(`/coaches/${slug}/requests`, data);
      void qc.invalidateQueries({ queryKey: ["coach", "sent"] });
      setSent(true);
    });
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {formError && <Alert>{formError}</Alert>}
      <TextArea
        label="Your message"
        name="message"
        maxLength={1000}
        placeholder="Tell the coach your level, goals and when you're free."
        error={e.message}
      />
      <Field label="Preferred first session (optional)" name="preferredAt" type="datetime-local" error={e.preferredAt} />
      <p className="text-xs text-slate-500">Your contact details are shared with the coach only if they accept.</p>
      <button type="submit" className="btn-primary w-full" disabled={submitting}>
        {submitting && <Spinner className="h-4 w-4" />} Send request
      </button>
    </form>
  );
}

export default function CoachDetailPage() {
  const { slug = "" } = useParams();
  const q = useCoach(slug);
  useTitle(q.data ? `${q.data.coach.name}, ${q.data.coach.sports.map((s) => s.name).join(" & ")} coach` : "Coach");

  if (q.isPending) return <PageLoader />;
  if (q.isError)
    return (
      <div className="container-page py-16">
        <EmptyState title="Coach not found" action={<Link to="/coaches" className="btn-primary">See all coaches</Link>}>
          {errorMessage(q.error)}
        </EmptyState>
      </div>
    );

  const { coach: c, approved } = q.data;

  return (
    <div className="container-page max-w-5xl py-10">
      <Link to="/coaches" className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> All coaches
      </Link>
      {!approved && (
        <div className="mt-4">
          <Alert kind="info">This profile is waiting for review, so only you can see it right now.</Alert>
        </div>
      )}
      <div className="mt-4 grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="card p-6 sm:p-8">
          <div className="flex flex-wrap items-center gap-5">
            <CoachAvatar name={c.name} photoUrl={c.photoUrl} className="h-24 w-24 rounded-full text-2xl" />
            <div>
              <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">{c.name}</h1>
              <p className="mt-1 text-slate-600">{c.headline}</p>
            </div>
          </div>
          <ul className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-700">
            <li className="flex items-center gap-1.5">
              <MapPin className="h-4 w-4 text-slate-400" aria-hidden="true" /> {c.city}
            </li>
            <li className="flex items-center gap-1.5">
              <Briefcase className="h-4 w-4 text-slate-400" aria-hidden="true" />
              {c.experienceYears > 0 ? `${c.experienceYears} year${c.experienceYears === 1 ? "" : "s"} of coaching` : "New coach"}
            </li>
          </ul>
          <div className="mt-4 flex flex-wrap gap-2">
            {c.sports.map((s) => (
              <span key={s.slug} className="rounded-full bg-brand-50 px-3 py-1 text-sm font-semibold text-brand-800">
                {s.name}
              </span>
            ))}
          </div>
          <h2 className="mt-8 text-lg font-bold text-slate-900">About</h2>
          <p className="mt-2 whitespace-pre-line text-slate-700">{c.bio}</p>
          {c.certifications.length > 0 && (
            <>
              <h2 className="mt-8 text-lg font-bold text-slate-900">Certifications</h2>
              <ul className="mt-2 space-y-1.5">
                {c.certifications.map((x) => (
                  <li key={x} className="flex items-start gap-2 text-slate-700">
                    <Award className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" /> {x}
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-xs text-slate-500">Certifications are listed by the coach. Ask to see them before you start.</p>
            </>
          )}
        </div>
        <aside className="card space-y-4 p-5 lg:sticky lg:top-24 lg:self-start">
          <p className="text-2xl font-extrabold text-slate-900">
            {c.hourlyRatePaise > 0 ? (
              <>
                {formatPaise(c.hourlyRatePaise)} <span className="text-base font-normal text-slate-500">per hour</span>
              </>
            ) : (
              "Rate on request"
            )}
          </p>
          <p className="text-sm text-slate-600">You agree on sessions and pay the coach directly. Catch Your Table doesn't charge for coaching requests.</p>
          {c.isSelf ? (
            <Link to="/coaches/join" className="btn-secondary w-full">
              Edit your profile
            </Link>
          ) : (
            <RequestForm slug={c.slug} name={c.name} />
          )}
        </aside>
      </div>
    </div>
  );
}
