import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { resetEnvCache } from "../../server/env.js";
import { resetPlacesCache } from "../../server/services/places.js";
import { filterPlaces, searchSavedVenues, type Place } from "../../shared/places.js";
import { makeVenue } from "./fixtures.js";
import { agent, app, signUp } from "./helpers.js";

const place = (over: Partial<Place> = {}): Place => ({
  slug: "test-turf-abc123", id: "x", name: "Test Turf", kind: "venue", sports: ["football"], address: "Baner Road", area: "Pune", pincode: "411045",
  lat: 18.5, lng: 73.8, phone: null, website: null, hours: null, source: "overture", provider: "Meta", ...over,
});

let server: Server | undefined;
async function publish(files: Record<string, unknown>) {
  server = createServer((req, res) => {
    const body = files[req.url!.slice(1)];
    res.statusCode = body === undefined ? 404 : 200;
    res.end(typeof body === "string" ? body : JSON.stringify(body ?? {}));
  });
  await new Promise<void>((r) => server!.listen(0, "127.0.0.1", r));
  process.env.LISTINGS_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  resetEnvCache();
}

beforeEach(() => resetPlacesCache());
afterEach(async () => {
  if (server) await new Promise((r) => server!.close(r));
  server = undefined;
  process.env.LISTINGS_URL = "http://127.0.0.1:9/listings";
  resetEnvCache();
});

describe("places", () => {
  it("serves the saved listings when the daily copy can't be reached", async () => {
    const cities = await request(app).get("/api/places").expect(200);
    const pune = cities.body.cities.find((c: { slug: string }) => c.slug === "pune");
    expect(pune.count).toBeGreaterThan(200);
    const res = await request(app).get("/api/places/pune").expect(200);
    expect(res.body.listings).toHaveLength(pune.count);
    expect(res.headers["cache-control"]).toMatch(/public/);
    const slugs = res.body.listings.map((p: Place) => p.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    await request(app).get("/api/places/atlantis").expect(404);
    await request(app).get("/api/places/..%2F..%2Fpackage").expect(404);
  });

  it("picks up newer published listings", async () => {
    const updatedAt = "2999-01-01T00:00:00Z";
    await publish({
      "index.json": { cities: [{ slug: "pune", name: "Pune", count: 1, updatedAt }] },
      "pune.json": { city: "Pune", slug: "pune", state: "Maharashtra", updatedAt, listings: [place()] },
    });
    const res = await request(app).get("/api/places/pune").expect(200);
    expect(res.body).toMatchObject({ updatedAt, listings: [{ name: "Test Turf" }] });
  });

  it("ignores broken, unsafe or older published listings", async () => {
    const saved = (await request(app).get("/api/places/pune")).body.listings.length;
    for (const bad of [
      "<html>oops</html>",
      { city: "Pune", slug: "pune", state: "", updatedAt: "2999-01-01T00:00:00Z", listings: [place({ website: "javascript:alert(1)" })] },
      { city: "Pune", slug: "pune", state: "", updatedAt: "2001-01-01T00:00:00Z", listings: [place()] },
    ]) {
      resetPlacesCache();
      await publish({ "pune.json": bad });
      expect((await request(app).get("/api/places/pune").expect(200)).body.listings).toHaveLength(saved);
      await new Promise((r) => server!.close(r));
      server = undefined;
    }
  });

  it("filters by sport and text", () => {
    const list = [place(), place({ slug: "b", name: "Café Smash", sports: ["badminton"], address: "Kothrud", phone: "+919800000000" })];
    expect(filterPlaces(list, { sport: "badminton" }).map((p) => p.slug)).toEqual(["b"]);
    expect(filterPlaces(list, { q: "cafe kothrud" }).map((p) => p.slug)).toEqual(["b"]);
    expect(filterPlaces(list, {})[0]!.slug).toBe("b");
    expect(filterPlaces(list, { q: "zzz" })).toEqual([]);
  });
});

describe("offline copy of bookable venues", () => {
  it("has approved venues only, no private fields, and searches like the live API", async () => {
    const { user: owner } = await signUp(agent(), { role: "OWNER" });
    const { venue } = await makeVenue(owner.id);
    await makeVenue(owner.id, { status: "DRAFT" });
    const res = await request(app).get("/api/venues/offline-copy").expect(200);
    expect(res.body.venues).toHaveLength(1);
    expect(res.body.venues[0].isSample).toBe(false);
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|ownerId|email/);
    for (const qs of ["", "city=pune", "city=mumbai", "sport=football", "sport=tennis", "q=arena", "maxPrice=400", "minPrice=400&maxPrice=600"]) {
      const live = (await request(app).get(`/api/venues?${qs}`)).body;
      const saved = searchSavedVenues(res.body.venues, new URLSearchParams(qs));
      expect(saved.venues.map((v) => v.slug), qs).toEqual(live.venues.map((v: { slug: string }) => v.slug));
    }
    expect(searchSavedVenues(res.body.venues, new URLSearchParams()).venues[0]!.slug).toBe(venue.slug);
  });
});
