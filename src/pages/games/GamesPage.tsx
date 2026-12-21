import { CalendarDays, MapPin, Plus, Users } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { FilterSelect, Pager } from "@/components/ListBits";
import { SportArt } from "@/components/SportArt";
import { EmptyState, PageLoader } from "@/components/ui";
import { errorMessage } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatDate, formatPaise, formatTime } from "@/lib/format";
import { useGames, useMyGames } from "@/lib/games";
import { useSports } from "@/lib/sports";
import { useTitle } from "@/lib/useTitle";
import { SKILL_LABEL, SKILL_LEVELS } from "../../../shared/schemas";
import type { GameCard as Game } from "../../../shared/types";
import { CITIES } from "../HomePage";

export function GameCard({ game, badge }: { game: Game; badge?: string }) {
  const spots = game.maxPlayers - game.playerCount;
  return (
    <Link to={`/games/${game.id}`} className="card group flex overflow-hidden transition hover:shadow-md">
      <SportArt slug={game.sport.slug} className="hidden w-28 shrink-0 sm:block" />
      <div className="min-w-0 flex-1 p-4">
        <div className="flex items-start justify-between gap-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-brand-700">
            {game.sport.name} · {SKILL_LABEL[game.skillLevel]}
          </p>
          {badge && <span className="shrink-0 rounded-full bg-brand-50 px-2 py-0.5 text-xs font-semibold text-brand-800">{badge}</span>}
        </div>
        <h3 className="mt-1 truncate font-bold text-slate-900 group-hover:text-brand-800">{game.title}</h3>
        <p className="mt-2 flex items-center gap-1.5 text-sm text-slate-600">
          <CalendarDays className="h-4 w-4 shrink-0" aria-hidden="true" />
          {formatDate(game.startsAt, { weekday: "short", day: "numeric", month: "short" })}, {formatTime(game.startsAt)} – {formatTime(game.endsAt)}
        </p>
        <p className="mt-1 flex items-center gap-1.5 truncate text-sm text-slate-600">
          <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="truncate">{game.place}</span>
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          <span className="flex items-center gap-1.5 font-semibold text-slate-800">
            <Users className="h-4 w-4" aria-hidden="true" />
            {game.status === "CANCELLED" ? "Cancelled" : spots > 0 ? `${spots} spot${spots === 1 ? "" : "s"} left` : "Full"}
            <span className="font-normal text-slate-500">
              ({game.playerCount}/{game.maxPlayers})
            </span>
          </span>
          <span className="text-slate-600">{game.feePaise > 0 ? `${formatPaise(game.feePaise)} per player` : "Free to join"}</span>
          <span className="text-slate-500">Host: {game.hostName}</span>
        </div>
      </div>
    </Link>
  );
}

export default function GamesPage() {
  const [params, setParams] = useSearchParams();
  const { user } = useAuth();
  const { data: sports } = useSports();
  const games = useGames(params);
  const mine = useMyGames(!!user);
  const city = params.get("city") ?? "";
  useTitle(city ? `Games in ${city}` : "Join a game");

  const update = (k: string, v: string) => {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v);
    else next.delete(k);
    if (k !== "page") next.delete("page");
    setParams(next, { replace: true });
  };

  const upcomingMine = (mine.data ?? []).filter((g) => g.status !== "CANCELLED" && new Date(g.endsAt).getTime() > Date.now());

  return (
    <div className="container-page py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">Join a game</h1>
          <p className="mt-2 max-w-2xl text-slate-600">Short of players? Looking for a match? Find a pickup game near you, or host one and let others join.</p>
        </div>
        <Link to="/games/new" className="btn-primary">
          <Plus className="h-4 w-4" aria-hidden="true" /> Host a game
        </Link>
      </div>

      {upcomingMine.length > 0 && (
        <section className="mt-8" aria-labelledby="mine-h">
          <h2 id="mine-h" className="text-lg font-bold text-slate-900">
            Your games
          </h2>
          <div className="mt-3 grid gap-4 md:grid-cols-2">
            {upcomingMine.map((g) => (
              <GameCard key={g.id} game={g} badge={g.isHost ? "Hosting" : "Joined"} />
            ))}
          </div>
        </section>
      )}

      <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:max-w-2xl">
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
        <FilterSelect label="Level" value={params.get("skill") ?? ""} onChange={(v) => update("skill", v)}>
          <option value="">Any level</option>
          {SKILL_LEVELS.filter((s) => s !== "ANY").map((s) => (
            <option key={s} value={s}>
              {SKILL_LABEL[s]}
            </option>
          ))}
        </FilterSelect>
      </div>

      <div className="mt-6">
        {games.isPending ? (
          <PageLoader />
        ) : games.isError ? (
          <EmptyState title="Couldn't load games">{errorMessage(games.error)}</EmptyState>
        ) : games.data.games.length === 0 ? (
          <EmptyState icon={<Users className="h-6 w-6" />} title="No games match yet" action={<Link to="/games/new" className="btn-primary">Host a game</Link>}>
            Be the first to post one. Pick a time and place, set how many players you need, and share the link with friends.
          </EmptyState>
        ) : (
          <>
            <p className="mb-3 text-sm text-slate-500">
              {games.data.total} upcoming game{games.data.total === 1 ? "" : "s"}
            </p>
            <div className="grid gap-4 md:grid-cols-2">
              {games.data.games.map((g) => (
                <GameCard key={g.id} game={g} />
              ))}
            </div>
            <Pager page={games.data.page} pages={games.data.pages} onPage={(p) => update("page", String(p))} />
          </>
        )}
      </div>
    </div>
  );
}
