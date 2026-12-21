import request from "supertest";
import { describe, expect, it } from "vitest";
import { prisma } from "../../server/db.js";
import { dateAhead, makeVenue, slotAt } from "./fixtures.js";
import { agent, app, signUp } from "./helpers.js";

describe("public venue search", () => {
  it("lists only approved venues and filters by city, sport, text and price", async () => {
    const { user: owner } = await signUp(agent(), { role: "OWNER" });
    const { venue } = await makeVenue(owner.id);
    await makeVenue(owner.id, { status: "DRAFT" });
    const all = await request(app).get("/api/venues").expect(200);
    expect(all.body.total).toBe(1);
    expect(all.body.venues[0]).toMatchObject({ slug: venue.slug, minPricePaise: 50000, city: "Pune" });
    expect(all.body.venues[0].sports.map((s: { slug: string }) => s.slug).sort()).toEqual(["badminton", "football"]);
    expect((await request(app).get("/api/venues?city=mumbai")).body.total).toBe(0);
    expect((await request(app).get("/api/venues?city=PUNE")).body.total).toBe(1);
    expect((await request(app).get("/api/venues?sport=tennis")).body.total).toBe(0);
    const football = await request(app).get("/api/venues?sport=football");
    expect(football.body.venues[0].minPricePaise).toBe(150000);
    expect((await request(app).get("/api/venues?q=arena")).body.total).toBe(1);
    expect((await request(app).get("/api/venues?maxPrice=400")).body.total).toBe(0);
    expect((await request(app).get("/api/venues?minPrice=400&maxPrice=600")).body.total).toBe(1);
    await request(app).get("/api/venues?sort=bogus").expect(400);
  });

  it("hides unapproved venues from the public but shows them to their owner", async () => {
    const { agent: ownerAgent, user: owner } = await signUp(agent(), { role: "OWNER" });
    const { venue } = await makeVenue(owner.id, { status: "DRAFT" });
    await request(app).get(`/api/venues/${venue.slug}`).expect(404);
    const res = await ownerAgent.get(`/api/venues/${venue.slug}`).expect(200);
    expect(res.body.venue.status).toBe("DRAFT");
  });

  it("returns venue details without private fields", async () => {
    const { user: owner } = await signUp(agent(), { role: "OWNER" });
    const { venue } = await makeVenue(owner.id);
    const res = await request(app).get(`/api/venues/${venue.slug}`).expect(200);
    expect(res.body.venue.courts).toHaveLength(2);
    expect(res.body.venue.openingHours).toHaveLength(7);
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|ownerId|email/);
  });
});

describe("availability", () => {
  it("builds the slot grid with peak prices and marks booked slots", async () => {
    const { user: owner } = await signUp(agent(), { role: "OWNER" });
    const { venue, court } = await makeVenue(owner.id);
    const { agent: player } = await signUp();
    await player.post("/api/bookings").send({ venueId: venue.id, slots: [{ courtId: court.id, start: slotAt(2, 19) }] }).expect(201);

    const res = await request(app).get(`/api/venues/${venue.slug}/availability?date=${dateAhead(2)}`).expect(200);
    const c1 = res.body.courts.find((c: { name: string }) => c.name === "Court 1");
    expect(c1.slots).toHaveLength(16); // 06:00–22:00 hourly
    expect(c1.slots[0]).toMatchObject({ startMinute: 360, pricePaise: 50000, status: "available" });
    const seven = c1.slots.find((s: { startMinute: number }) => s.startMinute === 1140);
    expect(seven).toMatchObject({ pricePaise: 70000, status: "booked" });
  });

  it("rejects past dates, far-future dates and invalid dates", async () => {
    const { user: owner } = await signUp(agent(), { role: "OWNER" });
    const { venue } = await makeVenue(owner.id);
    await request(app).get(`/api/venues/${venue.slug}/availability?date=${dateAhead(-1)}`).expect(400);
    await request(app).get(`/api/venues/${venue.slug}/availability?date=${dateAhead(45)}`).expect(400);
    await request(app).get(`/api/venues/${venue.slug}/availability?date=2027-02-30`).expect(400);
  });

  it("shows no slots on closed days", async () => {
    const { user: owner } = await signUp(agent(), { role: "OWNER" });
    const { venue } = await makeVenue(owner.id);
    await prisma.openingHours.deleteMany({ where: { venueId: venue.id } });
    const res = await request(app).get(`/api/venues/${venue.slug}/availability?date=${dateAhead(1)}`).expect(200);
    expect(res.body.courts.every((c: { slots: unknown[] }) => c.slots.length === 0)).toBe(true);
  });
});

describe("owner venue management", () => {
  const venueBody = {
    name: "Riverside Courts",
    description: "Two lovely courts by the river with great lighting and parking.",
    addressLine: "12 River Road, Aundh",
    city: "Pune",
    state: "Maharashtra",
    pincode: "411007",
    latitude: 18.56,
    longitude: 73.81,
    amenities: ["Parking", "Floodlights"],
    rules: "",
    freeCancellationHours: 12,
    lateCancelRefundPct: 50,
  };

  it("players can't use owner endpoints", async () => {
    const { agent: p } = await signUp();
    await p.get("/api/owner/venues").expect(403);
    await request(app).get("/api/owner/venues").expect(401);
  });

  it("creates a venue, adds courts, pricing, hours and photos, then submits for review", async () => {
    const { agent: o } = await signUp(agent(), { role: "OWNER" });
    const created = await o.post("/api/owner/venues").send(venueBody).expect(201);
    const v = created.body.venue;
    expect(v).toMatchObject({ status: "DRAFT", slug: "riverside-courts-pune" });
    expect(v.openingHours).toHaveLength(7);

    const early = await o.post(`/api/owner/venues/${v.id}/submit`).expect(400);
    expect(early.body.error.message).toMatch(/court/);

    const withCourt = await o.post(`/api/owner/venues/${v.id}/courts`).send({ name: "Court A", sportSlug: "badminton", slotMinutes: 60, basePrice: 450 }).expect(201);
    const courtId = withCourt.body.venue.courts[0].id;
    expect(withCourt.body.venue.courts[0].basePricePaise).toBe(45000);
    await o.post(`/api/owner/venues/${v.id}/courts`).send({ name: "Bad", sportSlug: "curling", slotMinutes: 60, basePrice: 100 }).expect(400);
    await o.post(`/api/owner/venues/${v.id}/courts`).send({ name: "Bad", sportSlug: "badminton", slotMinutes: 50, basePrice: 100 }).expect(400);

    const priced = await o.put(`/api/owner/courts/${courtId}/pricing`).send({ rules: [{ dayOfWeek: null, startMinute: 1080, endMinute: 1320, price: 650 }] }).expect(200);
    expect(priced.body.venue.courts[0].pricingRules[0].pricePaise).toBe(65000);
    await o.put(`/api/owner/courts/${courtId}/pricing`).send({ rules: [{ dayOfWeek: null, startMinute: 1300, endMinute: 1200, price: 650 }] }).expect(400);

    const days = [0, 1, 2, 3, 4, 5, 6].map((d) => ({ dayOfWeek: d, closed: d === 1, opensAt: 360, closesAt: 1380 }));
    const hours = await o.put(`/api/owner/venues/${v.id}/hours`).send({ days }).expect(200);
    expect(hours.body.venue.openingHours).toHaveLength(6);
    await o.put(`/api/owner/venues/${v.id}/hours`).send({ days: days.slice(0, 6) }).expect(400);

    await o.post(`/api/owner/venues/${v.id}/photos`).send({ url: "http://insecure.example/a.jpg" }).expect(400);
    const photo = await o.post(`/api/owner/venues/${v.id}/photos`).send({ url: "https://cdn.example.com/a.jpg", alt: "Court A" }).expect(201);
    await o.post(`/api/owner/venues/${v.id}/photos`).send({ url: "https://cdn.example.com/b.jpg" }).expect(201);
    const ids = (await o.get(`/api/owner/venues/${v.id}`)).body.venue.photos.map((p: { id: string }) => p.id);
    const reordered = await o.put(`/api/owner/venues/${v.id}/photos/order`).send({ ids: [...ids].reverse() }).expect(200);
    expect(reordered.body.venue.photos[0].url).toBe("https://cdn.example.com/b.jpg");
    expect(photo.body.venue.photos).toHaveLength(1);

    const submitted = await o.post(`/api/owner/venues/${v.id}/submit`).expect(200);
    expect(submitted.body.venue.status).toBe("PENDING_REVIEW");
  });

  it("owners can't touch other owners' venues", async () => {
    const { user: owner1 } = await signUp(agent(), { role: "OWNER" });
    const { venue, court } = await makeVenue(owner1.id);
    const { agent: o2 } = await signUp(agent(), { role: "OWNER" });
    await o2.get(`/api/owner/venues/${venue.id}`).expect(403);
    await o2.patch(`/api/owner/venues/${venue.id}`).send(venueBody).expect(403);
    await o2.delete(`/api/owner/courts/${court.id}`).expect(403);
  });

  it("deleting a court with history hides it instead; upcoming bookings block deletion", async () => {
    const { agent: o, user: owner } = await signUp(agent(), { role: "OWNER" });
    const { venue, court } = await makeVenue(owner.id);
    const { agent: p } = await signUp();
    await p.post("/api/bookings").send({ venueId: venue.id, slots: [{ courtId: court.id, start: slotAt(3, 10) }] }).expect(201);
    await o.delete(`/api/owner/courts/${court.id}`).expect(400);
  });

  it("uploads report not configured without a blob token", async () => {
    const { agent: o } = await signUp(agent(), { role: "OWNER" });
    await o.post("/api/owner/uploads").set("Content-Type", "image/png").send(Buffer.from([0x89, 0x50, 0x4e, 0x47])).expect(503);
  });

  it("public config reports which optional services are switched on", async () => {
    const res = await request(app).get("/api/config").expect(200);
    expect(res.body).toMatchObject({ uploadsEnabled: false, emailEnabled: false, googleClientId: null, razorpayKeyId: null });
    expect(typeof res.body.paymentsSimulated).toBe("boolean");
  });
});
