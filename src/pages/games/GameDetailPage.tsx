import { lazy, Suspense, useState } from "react";
import { ArrowLeft, CalendarDays, Check, Copy, IndianRupee, MapPin, Phone, Users } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { SportArt } from "@/components/SportArt";
import { Alert, EmptyState, PageLoader, Spinner } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatDate, formatPaise, formatTime } from "@/lib/format";
import { useGame } from "@/lib/games";
import { useTitle } from "@/lib/useTitle";
import { SKILL_LABEL } from "../../../shared/schemas";
import type { GameDetail } from "../../../shared/types";

const SinglePointMap = lazy(() => import("@/components/Map").then((m) => ({ default: m.SinglePointMap })));

export default function GameDetailPage() {
  const { id = "" } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const game = useGame(id);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  useTitle(game.data?.title ?? "Game");

  if (game.isPending) return <PageLoader />;
  if (game.isError)
    return (
      <div className="container-page py-16">
        <EmptyState title="Game not found" action={<Link to="/games" className="btn-primary">See all games</Link>}>
          {errorMessage(game.error)}
        </EmptyState>
      </div>
    );

  const g = game.data;
  const started = new Date(g.startsAt).getTime() <= Date.now();
  const finished = new Date(g.endsAt).getTime() <= Date.now();
  const spots = g.maxPlayers - g.playerCount;

  async function act(path: "join" | "leave" | "cancel") {
    if (!user) {
      navigate(`/login?next=${encodeURIComponent(`/games/${id}`)}`);
      return;
    }
    if (path === "cancel" && !window.confirm("Cancel this game? Everyone who joined will get an email.")) return;
    if (path === "leave" && !window.confirm("Leave this game?")) return;
    setBusy(true);
    setError(null);
    try {
      const { game: fresh } = await api.post<{ game: GameDetail }>(`/games/${id}/${path}`);
      qc.setQueryData(["game", id], fresh);
      void qc.invalidateQueries({ queryKey: ["games"] });
    } catch (err) {
      setError(errorMessage(err));
      void game.refetch();
    } finally {
      setBusy(false);
    }
  }

  async function share() {
    const url = window.location.href;
    try {
      if (navigator.share) await navigator.share({ title: g.title, url });
      else {
        await navigator.clipboard.writeText(url);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }
    } catch {
      // The person closed the share sheet.
    }
  }

  const statusNote =
    g.status === "CANCELLED" ? "This game was cancelled by the host." : finished ? "This game has finished." : started ? "This game has started." : null;

  return (
    <div className="container-page max-w-5xl py-10">
      <Link to="/games" className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> All games
      </Link>

      <div className="mt-4 grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          <div className="card overflow-hidden">
            <SportArt slug={g.sport.slug} className="h-40 w-full" label={g.sport.name} />
            <div className="p-6">
              <p className="text-sm font-semibold uppercase tracking-wide text-brand-700">
                {g.sport.name} · {SKILL_LABEL[g.skillLevel]}
              </p>
              <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-slate-900">{g.title}</h1>
              <p className="mt-1 text-sm text-slate-500">Hosted by {g.hostName}</p>
              <ul className="mt-5 space-y-3 text-slate-700">
                <li className="flex gap-3">
                  <CalendarDays className="mt-0.5 h-5 w-5 shrink-0 text-slate-400" aria-hidden="true" />
                  <span>
                    {formatDate(g.startsAt, { weekday: "long", day: "numeric", month: "long" })}, {formatTime(g.startsAt)} – {formatTime(g.endsAt)}
                  </span>
                </li>
                <li className="flex gap-3">
                  <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-slate-400" aria-hidden="true" />
                  <span>
                    {g.place}, {g.city}
                    {g.venue && (
                      <>
                        {" · "}
                        <Link to={`/venues/${g.venue.slug}`} className="font-medium text-brand-700 hover:underline">
                          View venue
                        </Link>
                      </>
                    )}
                  </span>
                </li>
                <li className="flex gap-3">
                  <IndianRupee className="mt-0.5 h-5 w-5 shrink-0 text-slate-400" aria-hidden="true" />
                  <span>{g.feePaise > 0 ? `${formatPaise(g.feePaise)} per player, paid to the host at the game` : "Free to join"}</span>
                </li>
              </ul>
              {g.description && <p className="mt-5 whitespace-pre-line border-t border-slate-100 pt-5 text-slate-700">{g.description}</p>}
            </div>
          </div>
          {g.latitude !== null && g.longitude !== null && (
            <div className="card overflow-hidden">
              <Suspense fallback={<div className="h-64" />}>
                <SinglePointMap lat={g.latitude} lng={g.longitude} label={g.place} className="h-64 w-full" />
              </Suspense>
            </div>
          )}
        </div>

        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <div className="card p-5">
            <p className="flex items-center gap-2 text-lg font-bold text-slate-900">
              <Users className="h-5 w-5" aria-hidden="true" />
              {g.playerCount} of {g.maxPlayers} players
            </p>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
              <div className="h-full rounded-full bg-brand-600" style={{ width: `${Math.min(100, (g.playerCount / g.maxPlayers) * 100)}%` }} />
            </div>
            <p className="mt-2 text-sm text-slate-600">{statusNote ?? (spots > 0 ? `${spots} spot${spots === 1 ? "" : "s"} left` : "This game is full")}</p>

            {error && (
              <div className="mt-3">
                <Alert>{error}</Alert>
              </div>
            )}

            {!statusNote && (
              <div className="mt-4 space-y-2">
                {g.isHost ? (
                  <button type="button" className="btn-danger w-full" disabled={busy} onClick={() => void act("cancel")}>
                    {busy && <Spinner className="h-4 w-4" />} Cancel game
                  </button>
                ) : g.joined ? (
                  <>
                    <Alert kind="success">You're in. See you there!</Alert>
                    <button type="button" className="btn-secondary w-full" disabled={busy} onClick={() => void act("leave")}>
                      {busy && <Spinner className="h-4 w-4" />} Leave game
                    </button>
                  </>
                ) : spots > 0 ? (
                  <button type="button" className="btn-primary w-full" disabled={busy} onClick={() => void act("join")}>
                    {busy && <Spinner className="h-4 w-4" />} {user ? "Join game" : "Sign in to join"}
                  </button>
                ) : null}
              </div>
            )}
            {g.hostPhone && !statusNote && (
              <a href={`tel:${g.hostPhone}`} className="mt-3 flex items-center gap-2 text-sm font-medium text-brand-700 hover:underline">
                <Phone className="h-4 w-4" aria-hidden="true" /> Call the host: {g.hostPhone}
              </a>
            )}
            <button type="button" className="btn-ghost mt-3 w-full text-sm" onClick={() => void share()}>
              {copied ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />} {copied ? "Link copied" : "Share this game"}
            </button>
          </div>

          <div className="card p-5">
            <h2 className="font-bold text-slate-900">Players</h2>
            <ul className="mt-3 space-y-2">
              {g.players.map((p, i) => (
                <li key={i} className="flex items-center gap-3 text-sm text-slate-700">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-50 font-semibold text-brand-800" aria-hidden="true">
                    {p.name.charAt(0).toUpperCase()}
                  </span>
                  {p.name}
                  {p.isHost && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">Host</span>}
                </li>
              ))}
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
}
