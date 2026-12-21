import { describe, expect, it } from "vitest";
import { prisma } from "../../server/db.js";
import { dateAhead, makeVenue, slotAt } from "./fixtures.js";
import { agent, signUp } from "./helpers.js";

async function setup() {
  const { agent: ownerAgent, user: owner } = await signUp(agent(), { role: "OWNER" });
  const { venue, court, turf } = await makeVenue(owner.id);
  const { agent: player, user } = await signUp();
  return { ownerAgent, owner, venue, court, turf, player, user };
}

async function paidBooking(player: ReturnType<typeof agent>, venueId: string, courtId: string, start: string) {
  const hold = await player.post("/api/bookings").send({ venueId, slots: [{ courtId, start }] }).expect(201);
  await player.post(`/api/bookings/${hold.body.booking.id}/simulate-payment`).expect(200);
  return hold.body.booking.id as string;
}

describe("owner calendar", () => {
  it("shows online bookings with the player's name, and walk-ins and blocks", async () => {
    const { ownerAgent, venue, court, turf, player } = await setup();
    await paidBooking(player, venue.id, court.id, slotAt(2, 10));
    await ownerAgent
      .post(`/api/owner/venues/${venue.id}/bookings`)
      .send({ kind: "WALK_IN", note: "Rahul, cash", slots: [{ courtId: court.id, start: slotAt(2, 11) }] })
      .expect(201);
    await ownerAgent.post(`/api/owner/venues/${venue.id}/bookings`).send({ kind: "BLOCK", note: "Maintenance", slots: [{ courtId: turf.id, start: slotAt(2, 9) }] }).expect(201);

    const cal = await ownerAgent.get(`/api/owner/venues/${venue.id}/calendar?date=${dateAhead(2)}`).expect(200);
    const c1 = cal.body.courts.find((c: { courtId: string }) => c.courtId === court.id);
    const t = cal.body.courts.find((c: { courtId: string }) => c.courtId === turf.id);
    const at = (slots: { start: string }[], iso: string) => slots.find((s) => s.start === iso) as unknown as { status: string; booking: { source: string; playerName: string | null; note: string | null } | null };
    expect(at(c1.slots, slotAt(2, 10)).booking).toMatchObject({ source: "ONLINE", playerName: "Test Player" });
    expect(at(c1.slots, slotAt(2, 11)).booking).toMatchObject({ source: "WALK_IN", playerName: null, note: "Rahul, cash" });
    expect(at(t.slots, slotAt(2, 9))).toMatchObject({ status: "blocked", booking: { source: "BLOCK" } });
    expect(at(c1.slots, slotAt(2, 12)).booking).toBeNull();

    // Players see these slots as taken.
    const pub = await player.get(`/api/venues/${venue.slug}/availability?date=${dateAhead(2)}`).expect(200);
    const pc = pub.body.courts.find((c: { courtId: string }) => c.courtId === court.id);
    expect(at(pc.slots, slotAt(2, 11)).status).toBe("booked");
    expect(JSON.stringify(pub.body)).not.toContain("Rahul");
  });

  it("walk-ins can't overlap existing bookings, and blocks are free", async () => {
    const { ownerAgent, venue, court, player } = await setup();
    await paidBooking(player, venue.id, court.id, slotAt(3, 10));
    await ownerAgent.post(`/api/owner/venues/${venue.id}/bookings`).send({ kind: "WALK_IN", slots: [{ courtId: court.id, start: slotAt(3, 10) }] }).expect(409);
    const block = await ownerAgent.post(`/api/owner/venues/${venue.id}/bookings`).send({ kind: "BLOCK", slots: [{ courtId: court.id, start: slotAt(3, 19) }] }).expect(201);
    const b = await prisma.booking.findUniqueOrThrow({ where: { id: block.body.booking.id } });
    expect(b).toMatchObject({ status: "CONFIRMED", source: "BLOCK", totalPaise: 0 });
    // Players can't book a blocked slot.
    await player.post("/api/bookings").send({ venueId: venue.id, slots: [{ courtId: court.id, start: slotAt(3, 19) }] }).expect(409);
  });

  it("owners can unblock slots and cancel walk-ins", async () => {
    const { ownerAgent, venue, court, player } = await setup();
    const block = await ownerAgent.post(`/api/owner/venues/${venue.id}/bookings`).send({ kind: "BLOCK", slots: [{ courtId: court.id, start: slotAt(4, 10) }] }).expect(201);
    await ownerAgent.post(`/api/bookings/${block.body.booking.id}/cancel`).send({}).expect(200);
    await player.post("/api/bookings").send({ venueId: venue.id, slots: [{ courtId: court.id, start: slotAt(4, 10) }] }).expect(201);
  });

  it("other owners and players can't see the calendar or add walk-ins", async () => {
    const { venue, court, player } = await setup();
    const { agent: other } = await signUp(agent(), { role: "OWNER" });
    await other.get(`/api/owner/venues/${venue.id}/calendar?date=${dateAhead(1)}`).expect(403);
    await other.post(`/api/owner/venues/${venue.id}/bookings`).send({ kind: "BLOCK", slots: [{ courtId: court.id, start: slotAt(1, 10) }] }).expect(403);
    await player.get(`/api/owner/venues/${venue.id}/calendar?date=${dateAhead(1)}`).expect(403);
  });

  it("validates the date and walk-in input", async () => {
    const { ownerAgent, venue, court } = await setup();
    await ownerAgent.get(`/api/owner/venues/${venue.id}/calendar?date=2026-02-30`).expect(400);
    await ownerAgent.get(`/api/owner/venues/${venue.id}/calendar`).expect(400);
    await ownerAgent.post(`/api/owner/venues/${venue.id}/bookings`).send({ kind: "FREE", slots: [{ courtId: court.id, start: slotAt(1, 10) }] }).expect(400);
    await ownerAgent.post(`/api/owner/venues/${venue.id}/bookings`).send({ kind: "WALK_IN", slots: [] }).expect(400);
    await ownerAgent.post(`/api/owner/venues/${venue.id}/bookings`).send({ kind: "WALK_IN", slots: [{ courtId: court.id, start: slotAt(1, 23) }] }).expect(400);
  });
});

describe("owner bookings and earnings", () => {
  it("lists upcoming and cancelled bookings without blocks", async () => {
    const { ownerAgent, venue, court, player } = await setup();
    const id = await paidBooking(player, venue.id, court.id, slotAt(5, 10));
    await ownerAgent.post(`/api/owner/venues/${venue.id}/bookings`).send({ kind: "WALK_IN", slots: [{ courtId: court.id, start: slotAt(5, 12) }] }).expect(201);
    await ownerAgent.post(`/api/owner/venues/${venue.id}/bookings`).send({ kind: "BLOCK", slots: [{ courtId: court.id, start: slotAt(5, 13) }] }).expect(201);

    const up = await ownerAgent.get("/api/owner/bookings?scope=upcoming").expect(200);
    expect(up.body.total).toBe(2);
    const online = up.body.bookings.find((b: { id: string }) => b.id === id);
    expect(online.player).toMatchObject({ name: "Test Player" });
    expect(up.body.bookings.find((b: { source: string }) => b.source === "WALK_IN").player).toBeNull();

    await player.post(`/api/bookings/${id}/cancel`).send({}).expect(200);
    const cancelled = await ownerAgent.get("/api/owner/bookings?scope=cancelled").expect(200);
    expect(cancelled.body.bookings.map((b: { id: string }) => b.id)).toEqual([id]);

    const { agent: other } = await signUp(agent(), { role: "OWNER" });
    expect((await other.get("/api/owner/bookings?scope=upcoming").expect(200)).body.total).toBe(0);
  });

  it("computes gross, refunds, commission and payout", async () => {
    const { ownerAgent, venue, court, turf, player } = await setup();
    await paidBooking(player, venue.id, court.id, slotAt(5, 10)); // ₹500
    const second = await paidBooking(player, venue.id, turf.id, slotAt(5, 10)); // ₹1,500
    await ownerAgent.post(`/api/owner/venues/${venue.id}/bookings`).send({ kind: "WALK_IN", slots: [{ courtId: court.id, start: slotAt(5, 18) }] }).expect(201); // ₹700
    await player.post(`/api/bookings/${second}/cancel`).send({}).expect(200); // full refund

    const s = await ownerAgent.get("/api/owner/stats?days=30").expect(200);
    expect(s.body).toMatchObject({
      onlineBookings: 1,
      cancelledBookings: 1,
      grossPaise: 200000,
      refundsPaise: 150000,
      commissionPaise: 5000,
      payoutPaise: 45000,
      walkInPaise: 70000,
    });
    expect(s.body.series).toHaveLength(30);
    expect(s.body.series.at(-1).netPaise).toBe(50000);

    const one = await ownerAgent.get(`/api/owner/stats?days=7&venueId=${venue.id}`).expect(200);
    expect(one.body.grossPaise).toBe(200000);
    const { agent: other } = await signUp(agent(), { role: "OWNER" });
    await other.get(`/api/owner/stats?venueId=${venue.id}`).expect(403);
    expect((await other.get("/api/owner/stats").expect(200)).body.grossPaise).toBe(0);
  });
});

describe("switching to an owner account", () => {
  it("players can become owners; the change is one-way and keeps their session", async () => {
    const { agent: a } = await signUp();
    await a.get("/api/owner/venues").expect(403);
    const res = await a.post("/api/auth/become-owner").send({}).expect(200);
    expect(res.body.user.role).toBe("OWNER");
    await a.get("/api/owner/venues").expect(200);
    expect((await a.post("/api/auth/become-owner").send({}).expect(200)).body.user.role).toBe("OWNER");
  });

  it("requires sign-in", async () => {
    await agent().post("/api/auth/become-owner").send({}).expect(401);
  });
});
