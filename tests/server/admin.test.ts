import { describe, expect, it } from "vitest";
import { prisma } from "../../server/db.js";
import { outbox } from "../../server/lib/mailer.js";
import { makeVenue, slotAt } from "./fixtures.js";
import { agent, signUp } from "./helpers.js";

async function admin() {
  const a = await signUp();
  await prisma.user.update({ where: { id: a.user.id }, data: { role: "ADMIN" } });
  return a;
}

describe("admin access", () => {
  it("is limited to admins", async () => {
    const { agent: p } = await signUp();
    const { agent: o } = await signUp(agent(), { role: "OWNER" });
    for (const a of [p, o]) {
      await a.get("/api/admin/overview").expect(403);
      await a.put("/api/admin/settings").send({ commissionPct: 0 }).expect(403);
    }
    await agent().get("/api/admin/overview").expect(401);
    const { agent: ad } = await admin();
    const ov = await ad.get("/api/admin/overview").expect(200);
    expect(ov.body).toMatchObject({ commissionPct: 10, pendingCoaches: 0, unreadMessages: 0 });
  });
});

describe("venue review", () => {
  it("approves, rejects with a reason, suspends and restores, emailing the owner", async () => {
    const { agent: ad } = await admin();
    const { user: owner } = await signUp(agent(), { role: "OWNER" });
    const { venue } = await makeVenue(owner.id, { status: "DRAFT" });
    await ad.post(`/api/admin/venues/${venue.id}/approve`).send({}).expect(400); // still a draft
    await prisma.venue.update({ where: { id: venue.id }, data: { status: "PENDING_REVIEW" } });

    const list = await ad.get("/api/admin/venues?status=PENDING_REVIEW").expect(200);
    expect(list.body.venues.map((v: { id: string }) => v.id)).toEqual([venue.id]);
    expect(list.body.venues[0].owner.email).toBe(owner.email);

    await ad.post(`/api/admin/venues/${venue.id}/reject`).send({ reason: "short" }).expect(400);
    outbox.length = 0;
    await ad.post(`/api/admin/venues/${venue.id}/reject`).send({ reason: "Please add photos of the actual courts." }).expect(200);
    expect(await prisma.venue.findUniqueOrThrow({ where: { id: venue.id } })).toMatchObject({ status: "REJECTED", rejectionReason: "Please add photos of the actual courts." });
    expect(outbox[0]?.to).toBe(owner.email);

    await ad.post(`/api/admin/venues/${venue.id}/approve`).send({}).expect(200);
    expect((await agent().get(`/api/venues/${venue.slug}`).expect(200)).body.venue.name).toBe("Test Arena");

    await ad.post(`/api/admin/venues/${venue.id}/suspend`).send({ reason: "Several players reported the venue was closed." }).expect(200);
    await agent().get(`/api/venues/${venue.slug}`).expect(404);
    await ad.post(`/api/admin/venues/${venue.id}/restore`).send({}).expect(200);
    await agent().get(`/api/venues/${venue.slug}`).expect(200);
  });
});

describe("coach review", () => {
  it("approves and hides coach profiles", async () => {
    const { agent: ad } = await admin();
    const { agent: c } = await signUp(agent(), { name: "Anil Rao" });
    await c
      .put("/api/coaches/me/profile")
      .send({ headline: "Football coach for adults", bio: "Former club player, coaching weekend sessions on fitness, passing and small-sided games.", sports: ["football"], city: "Pune", hourlyRate: 500, experienceYears: 4 })
      .expect(200);
    const pending = await ad.get("/api/admin/coaches?status=pending").expect(200);
    expect(pending.body.total).toBe(1);
    const id = pending.body.coaches[0].id;
    outbox.length = 0;
    await ad.post(`/api/admin/coaches/${id}/approve`).send({}).expect(200);
    expect(outbox).toHaveLength(1);
    expect((await agent().get("/api/coaches").expect(200)).body.total).toBe(1);
    await ad.post(`/api/admin/coaches/${id}/hide`).send({}).expect(200);
    expect((await agent().get("/api/coaches").expect(200)).body.total).toBe(0);
    await ad.post("/api/admin/coaches/nope/approve").send({}).expect(404);
  });
});

describe("users", () => {
  it("searches, changes roles and disables accounts, signing them out", async () => {
    const { agent: ad, user: me } = await admin();
    const { agent: p, user } = await signUp(agent(), { name: "Farhan Ali" });
    const found = await ad.get("/api/admin/users?q=farhan").expect(200);
    expect(found.body.users.map((u: { id: string }) => u.id)).toEqual([user.id]);

    await ad.patch(`/api/admin/users/${user.id}`).send({ disabled: true }).expect(200);
    expect((await p.get("/api/auth/me").expect(200)).body.user).toBeNull();
    await agent().post("/api/auth/login").send({ email: user.email, password: "password123" }).expect(403);

    await ad.patch(`/api/admin/users/${user.id}`).send({ disabled: false, role: "OWNER" }).expect(200);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).role).toBe("OWNER");
    await ad.patch(`/api/admin/users/${me.id}`).send({ disabled: true }).expect(400);
    await ad.patch(`/api/admin/users/${user.id}`).send({ role: "SUPER" }).expect(400);
  });

  it("won't make a venue owner a player while they own venues", async () => {
    const { agent: ad } = await admin();
    const { user: owner } = await signUp(agent(), { role: "OWNER" });
    await makeVenue(owner.id);
    await ad.patch(`/api/admin/users/${owner.id}`).send({ role: "PLAYER" }).expect(400);
  });
});

describe("bookings, settings and messages", () => {
  it("lists online bookings with payments, and admins can cancel with a full refund", async () => {
    const { agent: ad } = await admin();
    const { user: owner } = await signUp(agent(), { role: "OWNER" });
    const { venue, court } = await makeVenue(owner.id);
    const { agent: p } = await signUp();
    const hold = await p.post("/api/bookings").send({ venueId: venue.id, slots: [{ courtId: court.id, start: slotAt(1, 10) }] }).expect(201);
    await p.post(`/api/bookings/${hold.body.booking.id}/simulate-payment`).expect(200);
    const code = hold.body.booking.code as string;

    const list = await ad.get(`/api/admin/bookings?q=${code.toLowerCase()}`).expect(200);
    expect(list.body.bookings[0]).toMatchObject({ code, status: "CONFIRMED", paidPaise: 50000, refundedPaise: 0 });
    await ad.post(`/api/bookings/${hold.body.booking.id}/cancel`).send({ reason: "Venue closed for repairs" }).expect(200);
    const after = await ad.get("/api/admin/bookings?status=CANCELLED").expect(200);
    expect(after.body.bookings[0]).toMatchObject({ code, refundedPaise: 50000 });
  });

  it("changes the commission for new bookings only", async () => {
    const { agent: ad } = await admin();
    for (const bad of [-1, 31, 2.25, "5"]) await ad.put("/api/admin/settings").send({ commissionPct: bad }).expect(400);
    await ad.put("/api/admin/settings").send({ commissionPct: 7.5 }).expect(200);
    const { user: owner } = await signUp(agent(), { role: "OWNER" });
    const { venue, court } = await makeVenue(owner.id);
    const { agent: p } = await signUp();
    const hold = await p.post("/api/bookings").send({ venueId: venue.id, slots: [{ courtId: court.id, start: slotAt(1, 10) }] }).expect(201);
    expect((await prisma.booking.findUniqueOrThrow({ where: { id: hold.body.booking.id } })).platformFeePaise).toBe(3750);
    expect((await ad.get("/api/admin/overview").expect(200)).body.commissionPct).toBe(7.5);
  });

  it("shows contact messages and marks them handled", async () => {
    const { agent: ad } = await admin();
    await agent().post("/api/contact").send({ name: "Visitor", email: "visitor@example.com", topic: "Other", message: "Do you plan to list venues in Nagpur soon?" }).expect(201);
    const inbox = await ad.get("/api/admin/messages").expect(200);
    expect(inbox.body.total).toBe(1);
    await ad.patch(`/api/admin/messages/${inbox.body.messages[0].id}`).send({ handled: true }).expect(200);
    expect((await ad.get("/api/admin/messages").expect(200)).body.total).toBe(0);
    expect((await ad.get("/api/admin/messages?handled=1").expect(200)).body.total).toBe(1);
  });
});
