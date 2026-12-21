import { describe, expect, it } from "vitest";
import { prisma } from "../../server/db.js";
import { makeVenue, slotAt } from "./fixtures.js";
import { agent, signUp } from "./helpers.js";

let seq = 0;
async function pastBooking(userId: string, venueId: string, courtId: string, opts: { source?: "ONLINE" | "WALK_IN"; status?: "CONFIRMED" | "CANCELLED"; daysAgo?: number } = {}) {
  const start = new Date(slotAt(-(opts.daysAgo ?? 2), 10));
  seq += 1;
  return prisma.booking.create({
    data: {
      code: `CYT-REV${String(seq).padStart(3, "2").slice(-3)}`,
      userId,
      venueId,
      status: opts.status ?? "CONFIRMED",
      source: opts.source ?? "ONLINE",
      subtotalPaise: 50000,
      platformFeePaise: 5000,
      totalPaise: 50000,
      slots: { create: [{ courtId, startsAt: start, endsAt: new Date(start.getTime() + 3600000), pricePaise: 50000, active: opts.status !== "CANCELLED" }] },
    },
  });
}

async function setup() {
  const { user: owner } = await signUp(agent(), { role: "OWNER" });
  const { venue, court } = await makeVenue(owner.id);
  const { agent: player, user } = await signUp(agent(), { name: "Asha Kulkarni" });
  return { venue, court, player, user };
}

describe("reviews", () => {
  it("lets a player review a completed booking once and updates the venue rating", async () => {
    const { venue, court, player, user } = await setup();
    const b1 = await pastBooking(user.id, venue.id, court.id, { daysAgo: 2 });
    const b2 = await pastBooking(user.id, venue.id, court.id, { daysAgo: 3 });
    await player.post("/api/reviews").send({ bookingId: b1.id, rating: 5, comment: "Great lighting" }).expect(201);
    await player.post("/api/reviews").send({ bookingId: b1.id, rating: 1 }).expect(409);
    await player.post("/api/reviews").send({ bookingId: b2.id, rating: 4 }).expect(201);

    const v = await prisma.venue.findUniqueOrThrow({ where: { id: venue.id } });
    expect(v.ratingAvg).toBe(4.5);
    expect(v.ratingCount).toBe(2);

    const list = await agent().get(`/api/reviews/venue/${venue.id}`).expect(200);
    expect(list.body.summary).toMatchObject({ avg: 4.5, count: 2 });
    expect(list.body.summary.distribution.find((d: { rating: number }) => d.rating === 5).count).toBe(1);
    expect(list.body.reviews[0].author).toBe("Asha K.");
    expect(JSON.stringify(list.body)).not.toContain("Kulkarni");
  });

  it("refuses reviews for upcoming, cancelled, walk-in or someone else's bookings", async () => {
    const { venue, court, player, user } = await setup();
    const hold = await player.post("/api/bookings").send({ venueId: venue.id, slots: [{ courtId: court.id, start: slotAt(2, 10) }] }).expect(201);
    await player.post(`/api/bookings/${hold.body.booking.id}/simulate-payment`).expect(200);
    await player.post("/api/reviews").send({ bookingId: hold.body.booking.id, rating: 5 }).expect(400);

    const cancelled = await pastBooking(user.id, venue.id, court.id, { status: "CANCELLED" });
    await player.post("/api/reviews").send({ bookingId: cancelled.id, rating: 5 }).expect(400);
    const walkIn = await pastBooking(user.id, venue.id, court.id, { source: "WALK_IN", daysAgo: 4 });
    await player.post("/api/reviews").send({ bookingId: walkIn.id, rating: 5 }).expect(400);

    const { agent: stranger } = await signUp();
    const mine = await pastBooking(user.id, venue.id, court.id, { daysAgo: 5 });
    await stranger.post("/api/reviews").send({ bookingId: mine.id, rating: 5 }).expect(404);
    await agent().post("/api/reviews").send({ bookingId: mine.id, rating: 5 }).expect(401);
  });

  it("validates the rating and comment", async () => {
    const { venue, court, player, user } = await setup();
    const b = await pastBooking(user.id, venue.id, court.id);
    await player.post("/api/reviews").send({ bookingId: b.id, rating: 0 }).expect(400);
    await player.post("/api/reviews").send({ bookingId: b.id, rating: 6 }).expect(400);
    await player.post("/api/reviews").send({ bookingId: b.id, rating: 4.5 }).expect(400);
    await player.post("/api/reviews").send({ bookingId: b.id, rating: 4, comment: "x".repeat(1001) }).expect(400);
  });

  it("hides reviews of unapproved venues", async () => {
    const { user: owner } = await signUp(agent(), { role: "OWNER" });
    const { venue } = await makeVenue(owner.id, { status: "DRAFT" });
    await agent().get(`/api/reviews/venue/${venue.id}`).expect(404);
  });

  it("marks completed bookings as reviewable in the booking detail", async () => {
    const { venue, court, player, user } = await setup();
    const b = await pastBooking(user.id, venue.id, court.id);
    expect((await player.get(`/api/bookings/${b.id}`).expect(200)).body.booking.canReview).toBe(true);
    await player.post("/api/reviews").send({ bookingId: b.id, rating: 5 }).expect(201);
    expect((await player.get(`/api/bookings/${b.id}`).expect(200)).body.booking.canReview).toBe(false);
  });
});
