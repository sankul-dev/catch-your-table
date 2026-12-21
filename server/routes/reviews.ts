import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db.js";
import { Prisma } from "../generated/prisma/client.js";
import { handler } from "../lib/async.js";
import { requireAuth } from "../lib/auth.js";
import { badRequest, conflict, notFound } from "../lib/errors.js";
import { lastSlotEnd } from "../services/bookings.js";

export const reviewsRouter = Router();

const reviewSchema = z.object({
  bookingId: z.string().min(1).max(40),
  rating: z.number().int().min(1, "Choose a rating").max(5),
  comment: z.string().trim().max(1000, "Keep it under 1000 characters").default(""),
});

export async function recomputeVenueRating(tx: Prisma.TransactionClient, venueId: string) {
  const agg = await tx.review.aggregate({ where: { venueId }, _avg: { rating: true }, _count: { _all: true } });
  await tx.venue.update({ where: { id: venueId }, data: { ratingAvg: agg._avg.rating ?? 0, ratingCount: agg._count._all } });
}

reviewsRouter.post(
  "/",
  requireAuth,
  handler(async (req, res) => {
    const input = reviewSchema.parse(req.body);
    const booking = await prisma.booking.findUnique({ where: { id: input.bookingId }, include: { slots: true } });
    if (!booking || booking.userId !== req.user!.id) throw notFound("Booking not found");
    if (booking.source !== "ONLINE" || booking.status !== "CONFIRMED" || lastSlotEnd(booking.slots) > new Date()) {
      throw badRequest("You can review a venue after your booking there is completed");
    }
    try {
      const review = await prisma.$transaction(async (tx) => {
        const r = await tx.review.create({ data: { venueId: booking.venueId, userId: req.user!.id, bookingId: booking.id, rating: input.rating, comment: input.comment } });
        await recomputeVenueRating(tx, booking.venueId);
        return r;
      });
      res.status(201).json({ review: { id: review.id, rating: review.rating, comment: review.comment } });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") throw conflict("You've already reviewed this booking");
      throw err;
    }
  }),
);

reviewsRouter.get(
  "/venue/:venueId",
  handler(async (req, res) => {
    const page = z.coerce.number().int().min(1).max(200).default(1).parse(req.query.page ?? undefined);
    const venue = await prisma.venue.findUnique({ where: { id: String(req.params.venueId) }, select: { id: true, status: true, ratingAvg: true, ratingCount: true } });
    if (!venue || venue.status !== "APPROVED") throw notFound("Venue not found");
    const [rows, dist] = await Promise.all([
      prisma.review.findMany({
        where: { venueId: venue.id },
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * 10,
        take: 10,
        include: { user: { select: { name: true } } },
      }),
      prisma.review.groupBy({ by: ["rating"], where: { venueId: venue.id }, _count: { _all: true } }),
    ]);
    res.json({
      summary: { avg: Math.round(venue.ratingAvg * 10) / 10, count: venue.ratingCount, distribution: [5, 4, 3, 2, 1].map((r) => ({ rating: r, count: dist.find((d) => d.rating === r)?._count._all ?? 0 })) },
      // First name and initial only, for privacy.
      reviews: rows.map((r) => {
        const [first, last] = r.user.name.split(" ");
        return { id: r.id, rating: r.rating, comment: r.comment, createdAt: r.createdAt.toISOString(), author: last ? `${first} ${last.charAt(0)}.` : first };
      }),
      page,
      pages: Math.max(1, Math.ceil(venue.ratingCount / 10)),
    });
  }),
);
