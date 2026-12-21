import { GraduationCap, MapPin } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { clsx } from "clsx";
import { FilterSelect, Pager } from "@/components/ListBits";
import { EmptyState, PageLoader } from "@/components/ui";
import { errorMessage } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatDate, formatPaise } from "@/lib/format";
import { REQUEST_STATUS, useCoaches, useSentRequests } from "@/lib/games";
import { useSports } from "@/lib/sports";
import { useTitle } from "@/lib/useTitle";
import type { CoachCard as Coach } from "../../../shared/types";
import { CITIES } from "../HomePage";

export function CoachAvatar({ name, photoUrl, className }: { name: string; photoUrl: string | null; className: string }) {
  return photoUrl ? (
    <img src={photoUrl} alt="" className={clsx("object-cover", className)} loading="lazy" />
  ) : (
    <span className={clsx("flex items-center justify-center bg-brand-100 font-bold text-brand-800", className)} aria-hidden="true">
      {name
        .split(/\s+/)
        .slice(0, 2)
        .map((w) => w.charAt(0).toUpperCase())
        .join("")}
    </span>
  );
}

function CoachCard({ coach }: { coach: Coach }) {
  return (
    <Link to={`/coaches/${coach.slug}`} className="card group flex gap-4 p-5 transition hover:shadow-md">
      <CoachAvatar name={coach.name} photoUrl={coach.photoUrl} className="h-16 w-16 shrink-0 rounded-full text-lg" />
      <div className="min-w-0">
        <h3 className="font-bold text-slate-900 group-hover:text-brand-800">{coach.name}</h3>
        <p className="line-clamp-2 text-sm text-slate-600">{coach.headline}</p>
        <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-500">
          <span className="flex items-center gap-1">
            <MapPin className="h-3.5 w-3.5" aria-hidden="true" /> {coach.city}
          </span>
          <span>{coach.sports.map((s) => s.name).join(", ")}</span>
          <span>{coach.experienceYears > 0 ? `${coach.experienceYears} yr${coach.experienceYears === 1 ? "" : "s"} experience` : "New coach"}</span>
        </p>
        <p className="mt-2 font-semibold text-slate-900">
          {coach.hourlyRatePaise > 0 ? (
            <>
              {formatPaise(coach.hourlyRatePaise)} <span className="text-sm font-normal text-slate-500">per hour</span>
            </>
          ) : (
            "Rate on request"
          )}
        </p>
      </div>
    </Link>
  );
}

export default function CoachesPage() {
  const [params, setParams] = useSearchParams();
  const { user } = useAuth();
  const { data: sports } = useSports();
  const coaches = useCoaches(params);
  const sent = useSentRequests(!!user);
  const city = params.get("city") ?? "";
  useTitle(city ? `Coaches in ${city}` : "Find a coach");

  const update = (k: string, v: string) => {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v);
    else next.delete(k);
    if (k !== "page") next.delete("page");
    setParams(next, { replace: true });
  };

  return (
    <div className="container-page py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">Find a coach</h1>
          <p className="mt-2 max-w-2xl text-slate-600">Learn a new sport or sharpen your game with a local coach. Send a request, and the coach gets back to you to plan sessions.</p>
        </div>
        <Link to="/coaches/join" className="btn-secondary">
          <GraduationCap className="h-4 w-4" aria-hidden="true" /> Coach on Catch Your Table
        </Link>
      </div>

      {sent.data && sent.data.length > 0 && (
        <section className="mt-8" aria-labelledby="sent-h">
          <h2 id="sent-h" className="text-lg font-bold text-slate-900">
            Your requests
          </h2>
          <ul className="mt-3 grid gap-3 md:grid-cols-2">
            {sent.data.slice(0, 6).map((r) => (
              <li key={r.id} className="card p-4 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <Link to={`/coaches/${r.coach.slug}`} className="font-semibold text-slate-900 hover:text-brand-800">
                    {r.coach.name}
                  </Link>
                  <span className={clsx("rounded-full px-2 py-0.5 text-xs font-semibold", REQUEST_STATUS[r.status].className)}>{REQUEST_STATUS[r.status].label}</span>
                </div>
                <p className="mt-1 text-slate-500">Sent {formatDate(r.createdAt)}</p>
                {r.status === "ACCEPTED" && (r.coach.phone || r.coach.email) && (
                  <p className="mt-2 text-slate-700">
                    Contact:{" "}
                    {r.coach.phone && (
                      <a className="text-brand-700 hover:underline" href={`tel:${r.coach.phone}`}>
                        {r.coach.phone}
                      </a>
                    )}
                    {r.coach.phone && r.coach.email && " · "}
                    {r.coach.email && (
                      <a className="text-brand-700 hover:underline" href={`mailto:${r.coach.email}`}>
                        {r.coach.email}
                      </a>
                    )}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="mt-8 grid grid-cols-2 gap-3 lg:max-w-md">
        <FilterSelect label="City" value={city} onChange={(v) => update("city", v)}>
          <option value="">All cities</option>
          {CITIES.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </FilterSelect>
        <FilterSelect label="Sport" value={params.get("sport") ?? ""} onChange={(v) => update("sport", v)}>
          <option value="">All sports</option>
          {sports?.map((s) => (
            <option key={s.slug} value={s.slug}>
              {s.name}
            </option>
          ))}
        </FilterSelect>
      </div>

      <div className="mt-6">
        {coaches.isPending ? (
          <PageLoader />
        ) : coaches.isError ? (
          <EmptyState title="Couldn't load coaches">{errorMessage(coaches.error)}</EmptyState>
        ) : coaches.data.coaches.length === 0 ? (
          <EmptyState icon={<GraduationCap className="h-6 w-6" />} title="No coaches here yet" action={<Link to="/coaches/join" className="btn-primary">Become a coach</Link>}>
            We're adding coaches city by city. If you coach, create your profile and players near you can find you.
          </EmptyState>
        ) : (
          <>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {coaches.data.coaches.map((c) => (
                <CoachCard key={c.slug} coach={c} />
              ))}
            </div>
            <Pager page={coaches.data.page} pages={coaches.data.pages} onPage={(p) => update("page", String(p))} />
          </>
        )}
      </div>
    </div>
  );
}
