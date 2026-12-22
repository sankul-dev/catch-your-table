import { createHmac } from "node:crypto";
import request from "supertest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { prisma } from "../../server/db.js";
import { outbox } from "../../server/lib/mailer.js";
import { makeVenue, slotAt } from "./fixtures.js";
import { agent, app, signUp } from "./helpers.js";

async function setup(venueOpts: Parameters<typeof makeVenue>[1] = {}) {
  const { agent: ownerAgent, user: owner } = await signUp(agent(), { role: "OWNER" });
  const { venue, court, turf } = await makeVenue(owner.id, venueOpts);
  const { agent: player, user } = await signUp();
  return { ownerAgent, owner, venue, court, turf, player, user };
}

describe("holds", () => {
  it("creates a hold with server-side prices and a 10-minute expiry", async () => {
    const { venue, court, player } = await setup();
    const res = await player
      .post("/api/bookings")
      .send({ venueId: venue.id, slots: [{ courtId: court.id, start: slotAt(2, 10) }, { courtId: court.id, start: slotAt(2, 18) }] })
      .expect(201);
    const b = await prisma.booking.findUniqueOrThrow({ where: { id: res.body.booking.id }, include: { slots: true } });
    expect(b.status).toBe("PENDING_PAYMENT");
    expect(b.totalPaise).toBe(50000 + 70000);
    expect(b.platformFeePaise).toBe(12000);
    expect(b.code).toMatch(/^CYT-[A-Z2-9]{6}$/);
    const mins = (b.holdExpiresAt!.getTime() - Date.now()) / 60000;
    expect(mins).toBeGreaterThan(9);
    expect(mins).toBeLessThanOrEqual(10);
  });

  it("requires sign-in", async () => {
    const { venue, court } = await setup();
    await request(app).post("/api/bookings").send({ venueId: venue.id, slots: [{ courtId: court.id, start: slotAt(1, 10) }] }).expect(401);
  });

  it("rejects off-grid, out-of-hours, past, duplicate and foreign-court slots", async () => {
    const { venue, court, player, owner } = await setup();
    const other = await makeVenue(owner.id);
    const offGrid = new Date(new Date(slotAt(2, 10)).getTime() + 15 * 60000).toISOString();
    for (const slots of [
      [{ courtId: court.id, start: offGrid }],
      [{ courtId: court.id, start: slotAt(2, 23) }],
      [{ courtId: court.id, start: slotAt(2, 5) }],
      [{ courtId: court.id, start: slotAt(-1, 10) }],
      [{ courtId: court.id, start: slotAt(40, 10) }],
      [{ courtId: court.id, start: slotAt(2, 10) }, { courtId: court.id, start: slotAt(2, 10) }],
      [{ courtId: other.court.id, start: slotAt(2, 10) }],
    ]) {
      await player.post("/api/bookings").send({ venueId: venue.id, slots }).expect(400);
    }
    expect(await prisma.booking.count()).toBe(0);
  });

  it("refuses bookings at unapproved venues", async () => {
    const { owner, player } = await setup();
    const draft = await makeVenue(owner.id, { status: "DRAFT" });
    await player.post("/api/bookings").send({ venueId: draft.venue.id, slots: [{ courtId: draft.court.id, start: slotAt(1, 10) }] }).expect(404);
  });

  it("never lets two people hold the same slot, even at the same instant", async () => {
    const { venue, court } = await setup();
    const players = await Promise.all(Array.from({ length: 8 }, () => signUp()));
    const body = { venueId: venue.id, slots: [{ courtId: court.id, start: slotAt(3, 12) }] };
    const results = await Promise.all(players.map((p) => p.agent.post("/api/bookings").send(body)));
    const codes = results.map((r) => r.status).sort();
    expect(codes.filter((c) => c === 201)).toHaveLength(1);
    expect(codes.filter((c) => c === 409)).toHaveLength(7);
    expect(await prisma.bookingSlot.count({ where: { active: true } })).toBe(1);
  });

  it("answers every rival cleanly when many people race for the same slots", async () => {
    const { venue, court } = await setup();
    const players = await Promise.all(Array.from({ length: 6 }, () => signUp()));
    for (let round = 0; round < 6; round++) {
      const slots = [{ courtId: court.id, start: slotAt(3 + round, 12) }, { courtId: court.id, start: slotAt(3 + round, 13) }];
      const results = await Promise.all(
        players.map((p) => p.agent.post("/api/bookings").send({ venueId: venue.id, slots })),
      );
      expect(results.map((r) => r.status).sort()).toEqual([201, 409, 409, 409, 409, 409]);
      await prisma.booking.deleteMany();
    }
  });

  it("releases expired holds so others can book", async () => {
    const { venue, court, player } = await setup();
    const body = { venueId: venue.id, slots: [{ courtId: court.id, start: slotAt(3, 12) }] };
    const first = await player.post("/api/bookings").send(body).expect(201);
    const { agent: p2 } = await signUp();
    await p2.post("/api/bookings").send(body).expect(409);
    await prisma.booking.update({ where: { id: first.body.booking.id }, data: { holdExpiresAt: new Date(Date.now() - 1000) } });
    await p2.post("/api/bookings").send(body).expect(201);
    expect((await prisma.booking.findUniqueOrThrow({ where: { id: first.body.booking.id } })).status).toBe("EXPIRED");
  });

  it("limits a player to 3 unpaid holds", async () => {
    const { venue, court, player } = await setup();
    for (const h of [8, 9, 10]) await player.post("/api/bookings").send({ venueId: venue.id, slots: [{ courtId: court.id, start: slotAt(2, h) }] }).expect(201);
    await player.post("/api/bookings").send({ venueId: venue.id, slots: [{ courtId: court.id, start: slotAt(2, 11) }] }).expect(400);
  });

  it("other users can't see or pay someone else's booking", async () => {
    const { venue, court, player } = await setup();
    const res = await player.post("/api/bookings").send({ venueId: venue.id, slots: [{ courtId: court.id, start: slotAt(2, 10) }] }).expect(201);
    const { agent: stranger } = await signUp();
    await stranger.get(`/api/bookings/${res.body.booking.id}`).expect(404);
    await stranger.post(`/api/bookings/${res.body.booking.id}/simulate-payment`).expect(404);
  });
});

describe("simulated payment flow (no Razorpay keys)", () => {
  it("confirms the booking, records the payment and emails a confirmation", async () => {
    const { venue, court, player, user } = await setup();
    const hold = await player.post("/api/bookings").send({ venueId: venue.id, slots: [{ courtId: court.id, start: slotAt(2, 10) }] }).expect(201);
    const id = hold.body.booking.id;
    const pay = await player.post(`/api/bookings/${id}/pay`).expect(200);
    expect(pay.body.payment).toMatchObject({ mode: "simulated", amount: 50000 });
    const done = await player.post(`/api/bookings/${id}/simulate-payment`).expect(200);
    expect(done.body.result).toBe("confirmed");
    expect(done.body.booking).toMatchObject({ status: "CONFIRMED", canCancel: true, cancelRefundPct: 100 });
    expect(outbox.some((m) => m.to === user.email && m.subject.includes("Booking confirmed"))).toBe(true);
    // Idempotent
    const again = await player.post(`/api/bookings/${id}/simulate-payment`).expect(200);
    expect(again.body.result).toBe("confirmed");
    expect(await prisma.payment.count()).toBe(1);
    const list = await player.get("/api/bookings?scope=upcoming").expect(200);
    expect(list.body.bookings).toHaveLength(1);
  });

  it("refuses payment after the hold expired", async () => {
    const { venue, court, player } = await setup();
    const hold = await player.post("/api/bookings").send({ venueId: venue.id, slots: [{ courtId: court.id, start: slotAt(2, 10) }] }).expect(201);
    await prisma.booking.update({ where: { id: hold.body.booking.id }, data: { holdExpiresAt: new Date(Date.now() - 1000) } });
    await player.post(`/api/bookings/${hold.body.booking.id}/pay`).expect(400);
  });
});

describe("cancellation and refunds", () => {
  async function confirmed(hoursAheadDays: number, hour: number, venueOpts: Parameters<typeof makeVenue>[1] = {}) {
    const ctx = await setup(venueOpts);
    const hold = await ctx.player.post("/api/bookings").send({ venueId: ctx.venue.id, slots: [{ courtId: ctx.court.id, start: slotAt(hoursAheadDays, hour) }] }).expect(201);
    await ctx.player.post(`/api/bookings/${hold.body.booking.id}/simulate-payment`).expect(200);
    return { ...ctx, id: hold.body.booking.id as string };
  }

  it("full refund inside the free window, and the slot frees up", async () => {
    const { player, id, venue, court } = await confirmed(5, 10);
    const res = await player.post(`/api/bookings/${id}/cancel`).send({}).expect(200);
    expect(res.body).toMatchObject({ refundPaise: 50000, refundPct: 100 });
    expect(res.body.booking.status).toBe("CANCELLED");
    const payment = await prisma.payment.findFirstOrThrow({ where: { bookingId: id } });
    expect(payment.status).toBe("REFUNDED");
    const { agent: p2 } = await signUp();
    await p2.post("/api/bookings").send({ venueId: venue.id, slots: [{ courtId: court.id, start: slotAt(5, 10) }] }).expect(201);
    await player.post(`/api/bookings/${id}/cancel`).send({}).expect(400);
  });

  it("applies the late-cancellation percentage inside the window", async () => {
    const { player, id } = await confirmed(1, 21, { freeCancellationHours: 72, lateCancelRefundPct: 50 });
    const res = await player.post(`/api/bookings/${id}/cancel`).send({}).expect(200);
    expect(res.body).toMatchObject({ refundPaise: 35000, refundPct: 50 });
    expect((await prisma.payment.findFirstOrThrow({ where: { bookingId: id } })).status).toBe("PARTIALLY_REFUNDED");
  });

  it("the venue owner can cancel and the player always gets a full refund", async () => {
    const { ownerAgent, id } = await confirmed(1, 21, { freeCancellationHours: 72, lateCancelRefundPct: 0 });
    const res = await ownerAgent.post(`/api/bookings/${id}/cancel`).send({ reason: "Court maintenance" }).expect(200);
    expect(res.body.refundPaise).toBe(70000);
  });

  it("can't cancel after the slot has started", async () => {
    const { player, id } = await confirmed(2, 10);
    await prisma.bookingSlot.updateMany({ where: { bookingId: id }, data: { startsAt: new Date(Date.now() - 60000), endsAt: new Date(Date.now() + 3600000) } });
    await player.post(`/api/bookings/${id}/cancel`).send({}).expect(400);
  });

  it("cancelling an unpaid hold releases it without a refund", async () => {
    const { venue, court, player } = await setup();
    const hold = await player.post("/api/bookings").send({ venueId: venue.id, slots: [{ courtId: court.id, start: slotAt(2, 10) }] }).expect(201);
    const res = await player.post(`/api/bookings/${hold.body.booking.id}/cancel`).send({}).expect(200);
    expect(res.body.refundPaise).toBe(0);
    expect(await prisma.bookingSlot.count({ where: { active: true } })).toBe(0);
  });
});

describe("Razorpay integration", () => {
  const KEY_ID = "rzp_test_abc";
  const SECRET = "test_secret_value";
  const WEBHOOK_SECRET = "whsec_test";

  function withKeys() {
    process.env.RAZORPAY_KEY_ID = KEY_ID;
    process.env.RAZORPAY_KEY_SECRET = SECRET;
    process.env.RAZORPAY_WEBHOOK_SECRET = WEBHOOK_SECRET;
    return import("../../server/env.js").then((m) => m.resetEnvCache());
  }

  afterEach(async () => {
    delete process.env.RAZORPAY_KEY_ID;
    delete process.env.RAZORPAY_KEY_SECRET;
    delete process.env.RAZORPAY_WEBHOOK_SECRET;
    (await import("../../server/env.js")).resetEnvCache();
    vi.unstubAllGlobals();
  });

  function stubRazorpay(paymentStatus = "captured", amountOverride?: number) {
    const calls: { url: string; body: unknown }[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        const body = init?.body ? JSON.parse(String(init.body)) : undefined;
        calls.push({ url, body });
        if (url.endsWith("/orders")) return new Response(JSON.stringify({ id: "order_TEST1", amount: body.amount, currency: "INR", status: "created" }), { status: 200 });
        if (url.includes("/refund")) return new Response(JSON.stringify({ id: "rfnd_TEST1", amount: body.amount, status: "processed" }), { status: 200 });
        if (url.includes("/payments/")) return new Response(JSON.stringify({ id: "pay_TEST1", order_id: "order_TEST1", status: paymentStatus, amount: amountOverride ?? 50000, method: "upi" }), { status: 200 });
        return new Response("{}", { status: 404 });
      }),
    );
    return calls;
  }

  const sign = (s: string, secret: string) => createHmac("sha256", secret).update(s).digest("hex");

  it("creates one order per hold and confirms only with a valid signature", async () => {
    await withKeys();
    const calls = stubRazorpay();
    const { venue, court, player } = await setup();
    const hold = await player.post("/api/bookings").send({ venueId: venue.id, slots: [{ courtId: court.id, start: slotAt(2, 10) }] }).expect(201);
    const id = hold.body.booking.id;
    const pay = await player.post(`/api/bookings/${id}/pay`).expect(200);
    expect(pay.body.payment).toEqual({ mode: "razorpay", keyId: KEY_ID, orderId: "order_TEST1", amount: 50000, currency: "INR" });
    await player.post(`/api/bookings/${id}/pay`).expect(200);
    expect(calls.filter((c) => c.url.endsWith("/orders"))).toHaveLength(1);
    await player.post(`/api/bookings/${id}/simulate-payment`).expect(403);

    await player.post(`/api/bookings/${id}/verify`).send({ razorpay_order_id: "order_TEST1", razorpay_payment_id: "pay_TEST1", razorpay_signature: "forged" }).expect(400);
    expect((await prisma.booking.findUniqueOrThrow({ where: { id } })).status).toBe("PENDING_PAYMENT");

    const ok = await player
      .post(`/api/bookings/${id}/verify`)
      .send({ razorpay_order_id: "order_TEST1", razorpay_payment_id: "pay_TEST1", razorpay_signature: sign("order_TEST1|pay_TEST1", SECRET) })
      .expect(200);
    expect(ok.body.booking.status).toBe("CONFIRMED");
    expect(ok.body.booking.payment).toMatchObject({ status: "CAPTURED", method: "upi", reference: "pay_TEST1" });
  });

  it("rejects a valid signature if Razorpay reports a different amount", async () => {
    await withKeys();
    stubRazorpay("captured", 100);
    const { venue, court, player } = await setup();
    const hold = await player.post("/api/bookings").send({ venueId: venue.id, slots: [{ courtId: court.id, start: slotAt(2, 10) }] }).expect(201);
    await player.post(`/api/bookings/${hold.body.booking.id}/pay`).expect(200);
    await player
      .post(`/api/bookings/${hold.body.booking.id}/verify`)
      .send({ razorpay_order_id: "order_TEST1", razorpay_payment_id: "pay_TEST1", razorpay_signature: sign("order_TEST1|pay_TEST1", SECRET) })
      .expect(400);
  });

  it("webhook confirms bookings, ignores bad signatures, and refunds when the slot was lost", async () => {
    await withKeys();
    const calls = stubRazorpay();
    const { venue, court, player } = await setup();
    const hold = await player.post("/api/bookings").send({ venueId: venue.id, slots: [{ courtId: court.id, start: slotAt(2, 10) }] }).expect(201);
    const id = hold.body.booking.id;
    await player.post(`/api/bookings/${id}/pay`).expect(200);

    // Hold expires and someone else books the slot before the late payment arrives.
    await prisma.booking.update({ where: { id }, data: { holdExpiresAt: new Date(Date.now() - 1000) } });
    const { agent: p2 } = await signUp();
    await p2.post("/api/bookings").send({ venueId: venue.id, slots: [{ courtId: court.id, start: slotAt(2, 10) }] }).expect(201);

    const event = JSON.stringify({ event: "payment.captured", payload: { payment: { entity: { id: "pay_TEST1", order_id: "order_TEST1", amount: 50000, status: "captured", method: "upi" } } } });
    await request(app).post("/api/webhooks/razorpay").set("Content-Type", "application/json").set("X-Razorpay-Signature", "bad").send(event).expect(400);
    await request(app).post("/api/webhooks/razorpay").set("Content-Type", "application/json").set("X-Razorpay-Signature", sign(event, WEBHOOK_SECRET)).send(event).expect(200);

    const b = await prisma.booking.findUniqueOrThrow({ where: { id } });
    expect(b.status).toBe("CANCELLED");
    expect(calls.some((c) => c.url.includes("/payments/pay_TEST1/refund"))).toBe(true);
    expect((await prisma.payment.findFirstOrThrow({ where: { bookingId: id } })).status).toBe("REFUNDED");
  });

  it("late payment re-confirms an expired hold when the slot is still free", async () => {
    await withKeys();
    stubRazorpay();
    const { venue, court, player } = await setup();
    const hold = await player.post("/api/bookings").send({ venueId: venue.id, slots: [{ courtId: court.id, start: slotAt(2, 10) }] }).expect(201);
    const id = hold.body.booking.id;
    await player.post(`/api/bookings/${id}/pay`).expect(200);
    await prisma.booking.update({ where: { id }, data: { holdExpiresAt: new Date(Date.now() - 1000) } });
    await player.get("/api/bookings").expect(200); // triggers expiry
    expect((await prisma.booking.findUniqueOrThrow({ where: { id } })).status).toBe("EXPIRED");
    const event = JSON.stringify({ event: "payment.captured", payload: { payment: { entity: { id: "pay_TEST1", order_id: "order_TEST1", amount: 50000, status: "captured" } } } });
    await request(app).post("/api/webhooks/razorpay").set("Content-Type", "application/json").set("X-Razorpay-Signature", sign(event, WEBHOOK_SECRET)).send(event).expect(200);
    expect((await prisma.booking.findUniqueOrThrow({ where: { id } })).status).toBe("CONFIRMED");
  });
});
