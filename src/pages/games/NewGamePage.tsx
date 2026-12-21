import { useState, type FormEvent } from "react";
import { ArrowLeft } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Alert, Field, Select, Spinner, TextArea } from "@/components/ui";
import { api } from "@/lib/api";
import { useSports } from "@/lib/sports";
import { useTitle } from "@/lib/useTitle";
import { formValues, useZodForm } from "@/lib/useZodForm";
import { addDaysStr, todayIST, useVenueSearch } from "@/lib/venues";
import { GAME_DURATIONS, gameSchema, SKILL_LABEL, SKILL_LEVELS } from "../../../shared/schemas";
import type { GameDetail } from "../../../shared/types";
import { CITIES } from "../HomePage";

function durationLabel(m: number) {
  if (m < 60) return `${m} minutes`;
  const h = m / 60;
  return `${h} hour${h === 1 ? "" : "s"}`;
}

export default function NewGamePage() {
  useTitle("Host a game");
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { data: sports } = useSports();
  const { fieldErrors: e, formError, submitting, submit } = useZodForm(gameSchema);
  const [where, setWhere] = useState<"venue" | "other">("venue");
  const [city, setCity] = useState("Pune");
  const [sport, setSport] = useState("");
  const venueParams = new URLSearchParams({ city, pageSize: "50", ...(sport ? { sport } : {}) });
  const venues = useVenueSearch(venueParams);
  const today = todayIST();

  async function onSubmit(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const v = formValues(ev.currentTarget);
    const raw = where === "venue" ? { ...v, addressText: "", city: "" } : { ...v, venueId: "" };
    await submit(raw, async (data) => {
      const { game } = await api.post<{ game: GameDetail }>("/games", data);
      qc.setQueryData(["game", game.id], game);
      void qc.invalidateQueries({ queryKey: ["games"] });
      navigate(`/games/${game.id}`, { replace: true });
    });
  }

  return (
    <div className="container-page max-w-3xl py-10">
      <Link to="/games" className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> All games
      </Link>
      <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-slate-900">Host a game</h1>
      <p className="mt-2 text-slate-600">
        Post a game and players can join until it's full. Posting a game doesn't book a court. If you're playing at a venue, book the court separately.
      </p>

      <form onSubmit={onSubmit} noValidate className="card mt-8 space-y-6 p-6 sm:p-8">
        {formError && <Alert>{formError}</Alert>}
        <div className="grid gap-4 sm:grid-cols-2">
          <Select label="Sport" name="sportSlug" value={sport} onChange={(ev) => setSport(ev.target.value)} error={e.sportSlug}>
            <option value="" disabled>
              Choose a sport
            </option>
            {sports?.map((s) => (
              <option key={s.slug} value={s.slug}>
                {s.name}
              </option>
            ))}
          </Select>
          <Select label="Level" name="skillLevel" defaultValue="ANY" error={e.skillLevel}>
            {SKILL_LEVELS.map((s) => (
              <option key={s} value={s}>
                {SKILL_LABEL[s]}
              </option>
            ))}
          </Select>
        </div>
        <Field label="Title" name="title" maxLength={80} placeholder="Friday night 5-a-side" error={e.title} />

        <fieldset>
          <legend className="label">Where</legend>
          <div className="mt-1 flex flex-wrap gap-2">
            {(
              [
                ["venue", "At a venue on Catch Your Table"],
                ["other", "Somewhere else"],
              ] as const
            ).map(([k, label]) => (
              <label key={k} className={`cursor-pointer rounded-full border px-4 py-2 text-sm font-medium ${where === k ? "border-brand-600 bg-brand-50 text-brand-800" : "border-slate-200 text-slate-700"}`}>
                <input type="radio" name="where" value={k} checked={where === k} onChange={() => setWhere(k)} className="sr-only" />
                {label}
              </label>
            ))}
          </div>
        </fieldset>

        {where === "venue" ? (
          <div className="grid gap-4 sm:grid-cols-[180px_1fr]">
            <Select label="City" value={city} onChange={(ev) => setCity(ev.target.value)}>
              {CITIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </Select>
            <Select label="Venue" name="venueId" defaultValue="" key={`${city}-${sport}`} error={e.venueId ?? e.addressText}>
              <option value="" disabled>
                {venues.isPending ? "Loading venues…" : venues.data?.venues.length ? "Choose a venue" : "No venues found here"}
              </option>
              {venues.data?.venues.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}, {v.addressLine}
                </option>
              ))}
            </Select>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-[1fr_180px]">
            <Field label="Place" name="addressText" maxLength={200} placeholder="Society clubhouse court, Baner" error={e.addressText} />
            <Field label="City" name="city" maxLength={60} defaultValue="Pune" error={e.city} />
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Date" name="date" type="date" min={today} max={addDaysStr(today, 60)} defaultValue={addDaysStr(today, 1)} error={e.date} />
          <Field label="Start time" name="startTime" type="time" step={900} defaultValue="18:00" error={e.startTime} />
          <Select label="Duration" name="durationMinutes" defaultValue="60" error={e.durationMinutes}>
            {GAME_DURATIONS.map((m) => (
              <option key={m} value={m}>
                {durationLabel(m)}
              </option>
            ))}
          </Select>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Total players, including you" name="maxPlayers" type="number" min={2} max={50} defaultValue={4} error={e.maxPlayers} />
          <Field
            label="Cost per player (₹)"
            name="feeRupees"
            type="number"
            min={0}
            defaultValue={0}
            error={e.feeRupees}
            hint="Each player's share of the court fee, paid to you at the game. Use 0 if it's free."
          />
        </div>
        <TextArea label="Details (optional)" name="description" maxLength={1000} placeholder="What to bring, how you'll split teams, anything players should know." error={e.description} />
        <button type="submit" className="btn-primary" disabled={submitting}>
          {submitting && <Spinner className="h-4 w-4" />} Post game
        </button>
      </form>
    </div>
  );
}
