import { readFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import type { CityPlaces, PlaceCity } from "../../shared/places.js";
import { env } from "../env.js";

const DEFAULT_URL = "https://github.com/sankul-dev/catch-your-table/releases/download/listings-latest";
const FRESH_MS = 30 * 60 * 1000;
const RETRY_MS = 5 * 60 * 1000;
const TIMEOUT_MS = 4000;

const placeSchema = z.object({
  slug: z.string().regex(/^[a-z0-9-]+$/),
  id: z.string(),
  name: z.string().min(1),
  kind: z.enum(["venue", "academy"]),
  sports: z.array(z.string()),
  address: z.string(),
  area: z.string(),
  pincode: z.string().nullable(),
  lat: z.number(),
  lng: z.number(),
  phone: z.string().regex(/^\+\d+$/).nullable(),
  website: z.string().regex(/^https?:\/\//i).nullable(),
  hours: z.string().nullable(),
  source: z.enum(["overture", "osm"]),
  provider: z.string(),
});
const citySchema = z.object({ city: z.string(), slug: z.string(), state: z.string(), updatedAt: z.string(), listings: z.array(placeSchema) });
const indexSchema = z.object({ cities: z.array(z.object({ slug: z.string().regex(/^[a-z-]+$/), name: z.string(), count: z.number(), updatedAt: z.string() })) });

interface Entry<T> {
  value: T;
  checkAgainAt: number;
}
const cache = new Map<string, Entry<unknown>>();
const inFlight = new Map<string, Promise<unknown>>();

export function resetPlacesCache() {
  cache.clear();
}

async function bundled<T>(file: string, schema: z.ZodType<T>): Promise<T> {
  return schema.parse(JSON.parse(await readFile(path.join(process.cwd(), "listings", "data", file), "utf8")));
}

/**
 * The newest copy of a listings file. The daily job publishes fresh files; if they can't be
 * fetched we keep serving what we have, starting with the copy shipped with the code.
 */
async function load<T extends object>(file: string, schema: z.ZodType<T>, stamp: (v: T) => string): Promise<T> {
  const hit = cache.get(file) as Entry<T> | undefined;
  if (hit && Date.now() < hit.checkAgainAt) return hit.value;
  const running = inFlight.get(file) as Promise<T> | undefined;
  if (running) return running;
  const job = (async () => {
    const saved: T = hit?.value ?? (await bundled(file, schema));
    let value = saved;
    let wait = FRESH_MS;
    try {
      const res = await fetch(`${(env().LISTINGS_URL ?? DEFAULT_URL).replace(/\/$/, "")}/${file}`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const latest = schema.parse(await res.json());
      if (stamp(latest) > stamp(saved)) value = latest;
    } catch (err) {
      wait = RETRY_MS;
      if (env().NODE_ENV !== "test") console.warn(`Using the saved ${file}: ${(err as Error).message}`);
    }
    cache.set(file, { value, checkAgainAt: Date.now() + wait });
    return value;
  })();
  inFlight.set(file, job);
  try {
    return await job;
  } finally {
    inFlight.delete(file);
  }
}

export async function placeCities(): Promise<PlaceCity[]> {
  const index = await load("index.json", indexSchema, (v) => v.cities.reduce((max, c) => (c.updatedAt > max ? c.updatedAt : max), ""));
  return index.cities;
}

export async function cityPlaces(slug: string): Promise<CityPlaces | null> {
  if (!(await placeCities()).some((c) => c.slug === slug)) return null;
  return load(`${slug}.json`, citySchema, (v) => v.updatedAt);
}
