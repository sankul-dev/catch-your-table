import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db.js";
import type { Prisma } from "../generated/prisma/client.js";
import { handler } from "../lib/async.js";
import { requireAuth } from "../lib/auth.js";
import { forbidden, notFound } from "../lib/errors.js";
import { createHold, displayStatus, expireStaleHolds, firstSlotStart, refundPctForPlayerCancel } from "../services/bookings.js";
import { cancelBooking, simulatePayment, startPayment, verifyAndConfirm } from "../services/payments.js";

export const bookingsRouter = Router();
bookingsRouter.use(requireAuth);

const bookingInclude = {
  venue: { select: { id: true, slug: true, name: true, addressLine: true, city: true, timezone: true, phone: true, ownerId: true, freeCancellationHours: true, lateCancelRefundPct: true, latitude: true, longitude: true, photos: { orderBy: { sortOrder: "asc" }, take: 1, select: { url: true, alt: true } } } },
  slots: { include: { court: { select: { name: true, sport: { select: { slug: true, name: true } } } } }, orderBy: { startsAt: "asc" } },
  payments: { include: { refunds: true }, orderBy: { createdAt: "asc" } },
  review: { select: { id: true, rating: true } },
  user: { select: { name: true, email: true, phone: true } },
} satisfies Prisma.BookingInclude;

type FullBooking = Prisma.BookingGetPayload<{ include: typeof bookingInclude }>;

export function serializeBooking(b: FullBooking, now = new Date()) {
  const start = b.slots.length ? firstSlotStart(b.slots) : null;
  const status = displayStatus(b, b.slots, now);
  const refundPct = b.status === "CONFIRMED" && start ? refundPctForPlayerCancel(b.venue, start, now) : null;
  const refunds = b.payments.flatMap((p) => p.refunds);
  return {
    id: b.id,
    code: b.code,
    status,
    source: b.source,
    subtotalPaise: b.subtotalPaise,
    totalPaise: b.totalPaise,
    platformFeePaise: b.platformFeePaise,
    holdExpiresAt: b.holdExpiresAt?.toISOString() ?? null,
    createdAt: b.createdAt.toISOString(),
    cancelledAt: b.cancelledAt?.toISOString() ?? null,
    cancelReason: b.cancelReason,
    note: b.note,
    venue: {
      id: b.venue.id,
      slug: b.venue.slug,
      name: b.venue.name,
      addressLine: b.venue.addressLine,
      city: b.venue.city,
      timezone: b.venue.timezone,
      phone: b.venue.phone,
      latitude: b.venue.latitude,
      longitude: b.venue.longitude,
      photo: b.venue.photos[0] ?? null,
      freeCancellationHours: b.venue.freeCancellationHours,
      lateCancelRefundPct: b.venue.lateCancelRefundPct,
    },
    slots: b.slots.map((s) => ({ id: s.id, courtId: s.courtId, courtName: s.court.name, sport: s.court.sport, start: s.startsAt.toISOString(), end: s.endsAt.toISOString(), pricePaise: s.pricePaise })),
    player: b.user,
    payment: (() => {
      const p = b.payments.find((x) => x.status !== "CREATED" && x.status !== "FAILED") ?? null;
      return p ? { status: p.status, method: p.method, amountPaise: p.amountPaise, reference: p.providerPaymentId } : null;
    })(),
    refunds: refunds.map((r) => ({ amountPaise: r.amountPaise, status: r.status, createdAt: r.createdAt.toISOString() })),
    canCancel: (b.status === "CONFIRMED" && refundPct !== null) || b.status === "PENDING_PAYMENT",
    cancelRefundPct: b.status === "PENDING_PAYMENT" ? 0 : refundPct,
    canReview: status === "COMPLETED" && !b.review && b.source === "ONLINE",
    review: b.review,
  };
}

async function loadForUser(id: string, user: { id: string; role: string }) {
  const b = await prisma.booking.findUnique({ where: { id }, include: bookingInclude });
  if (!b) throw notFound("Booking not found");
  const isOwner = b.venue.ownerId === user.id;
  if (b.userId !== user.id && !isOwner && user.role !== "ADMIN") throw notFound("Booking not found");
  return { booking: b, isPlayer: b.userId === user.id, isVenueOwner: isOwner };
}

const createSchema = z.object({
  venueId: z.string().min(1).max(40),
  slots: z.array(z.object({ courtId: z.string().min(1).max(40), start: z.string().datetime() })).min(1).max(8),
});

bookingsRouter.post(
  "/",
  handler(async (req, res) => {
    const input = createSchema.parse(req.body);
    const hold = await createHold(req.user!.id, input.venueId, input.slots);
    res.status(201).json({ booking: { id: hold.id, code: hold.code, holdExpiresAt: hold.holdExpiresAt?.toISOString() } });
  }),
);

bookingsRouter.get(
  "/",
  handler(async (req, res) => {
    await expireStaleHolds();
    const scope = z.enum(["upcoming", "past", "all"]).default("upcoming").parse(req.query.scope ?? undefined);
    const now = new Date();
    const where: Prisma.BookingWhereInput = { userId: req.user!.id, source: "ONLINE" };
    if (scope === "upcoming") {
      where.status = { in: ["PENDING_PAYMENT", "CONFIRMED"] };
      where.slots = { some: { endsAt: { gt: now } } };
    } else if (scope === "past") {
      where.OR = [{ status: { in: ["CANCELLED", "EXPIRED", "COMPLETED"] } }, { status: "CONFIRMED", slots: { every: { endsAt: { lte: now } } } }];
    }
    const rows = await prisma.booking.findMany({ where, include: bookingInclude, orderBy: { createdAt: "desc" }, take: 100 });
    const list = rows.map((b) => serializeBooking(b, now));
    if (scope === "upcoming") list.sort((a, b) => (a.slots[0]?.start ?? "").localeCompare(b.slots[0]?.start ?? ""));
    res.json({ bookings: list });
  }),
);

bookingsRouter.get(
  "/:id",
  handler(async (req, res) => {
    await expireStaleHolds();
    const { booking } = await loadForUser(String(req.params.id), req.user!);
    res.json({ booking: serializeBooking(booking) });
  }),
);

bookingsRouter.post(
  "/:id/pay",
  handler(async (req, res) => {
    await expireStaleHolds();
    const { booking, isPlayer } = await loadForUser(String(req.params.id), req.user!);
    if (!isPlayer) throw forbidden();
    const start = await startPayment(booking);
    res.json({
      payment: start,
      prefill: { name: req.user!.name, email: req.user!.email, contact: req.user!.phone ?? undefined },
      description: `${booking.venue.name} · ${booking.code}`,
    });
  }),
);

const verifySchema = z.object({
  razorpay_order_id: z.string().min(1).max(100),
  razorpay_payment_id: z.string().min(1).max(100),
  razorpay_signature: z.string().min(1).max(200),
});

bookingsRouter.post(
  "/:id/verify",
  handler(async (req, res) => {
    const { booking, isPlayer } = await loadForUser(String(req.params.id), req.user!);
    if (!isPlayer) throw forbidden();
    const v = verifySchema.parse(req.body);
    const result = await verifyAndConfirm(booking.id, v.razorpay_order_id, v.razorpay_payment_id, v.razorpay_signature);
    const fresh = await loadForUser(booking.id, req.user!);
    res.json({ result: result.status, booking: serializeBooking(fresh.booking) });
  }),
);

bookingsRouter.post(
  "/:id/simulate-payment",
  handler(async (req, res) => {
    await expireStaleHolds();
    const { booking, isPlayer } = await loadForUser(String(req.params.id), req.user!);
    if (!isPlayer) throw forbidden();
    if (booking.status !== "PENDING_PAYMENT") {
      res.json({ result: booking.status === "CONFIRMED" ? "confirmed" : "invalid", booking: serializeBooking(booking) });
      return;
    }
    const result = await simulatePayment(booking.id);
    const fresh = await loadForUser(booking.id, req.user!);
    res.json({ result: result.status, booking: serializeBooking(fresh.booking) });
  }),
);

bookingsRouter.post(
  "/:id/cancel",
  handler(async (req, res) => {
    const { booking, isPlayer, isVenueOwner } = await loadForUser(String(req.params.id), req.user!);
    const { reason } = z.object({ reason: z.string().trim().max(300).optional() }).parse(req.body ?? {});
    const by = isPlayer && booking.source === "ONLINE" ? "player" : isVenueOwner ? "venue" : req.user!.role === "ADMIN" ? "admin" : null;
    if (!by) throw forbidden();
    const result = await cancelBooking(booking.id, by, reason ?? null);
    const fresh = await loadForUser(booking.id, req.user!);
    res.json({ ...result, booking: serializeBooking(fresh.booking) });
  }),
);
