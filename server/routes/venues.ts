import { Router } from "express";
import { z } from "zod";
import { venueSearchSchema } from "../../shared/schemas.js";
import { prisma } from "../db.js";
import type { Prisma } from "../generated/prisma/client.js";
import { handler } from "../lib/async.js";
import { badRequest, notFound } from "../lib/errors.js";
import { BOOKING_WINDOW_DAYS, venueAvailability } from "../services/availability.js";
import { addDays, isValidDateString, todayIn } from "../services/time.js";
import { expireStaleHolds } from "../services/bookings.js";
import { minPrice, sportsOf, toVenueCard, venueCardInclude } from "../services/venues.js";

export const venuesRouter = Router();

venuesRouter.get(
  "/cities",
  handler(async (_req, res) => {
    const rows = await prisma.venue.groupBy({ by: ["city"], where: { status: "APPROVED" }, _count: { _all: true }, orderBy: { city: "asc" } });
    res.set("Cache-Control", "public, max-age=300");
    res.json({ cities: rows.map((r) => ({ name: r.city, venues: r._count._all })) });
  }),
);

venuesRouter.get(
  "/",
  handler(async (req, res) => {
    const q = venueSearchSchema.parse(req.query);
    const where: Prisma.VenueWhereInput = { status: "APPROVED" };
    if (q.city) where.city = { equals: q.city, mode: "insensitive" };
    if (q.sport) where.courts = { some: { active: true, sport: { slug: q.sport } } };
    if (q.q) {
      where.OR = [
        { name: { contains: q.q, mode: "insensitive" } },
        { addressLine: { contains: q.q, mode: "insensitive" } },
        { description: { contains: q.q, mode: "insensitive" } },
      ];
    }
    if (q.amenities?.length) where.amenities = { hasEvery: q.amenities };

    const venues = await prisma.venue.findMany({ where, include: venueCardInclude, take: 1000 });
    let cards = venues.map(toVenueCard).filter((c) => c.minPricePaise !== null);
    if (q.sport) {
      // Price shown should reflect courts for the chosen sport only.
      cards = cards.map((c) => {
        const v = venues.find((x) => x.id === c.id)!;
        const courts = v.courts.filter((ct) => ct.sport.slug === q.sport);
        return { ...c, minPricePaise: minPrice({ courts }) };
      });
    }
    if (q.minPrice !== undefined) cards = cards.filter((c) => c.minPricePaise! >= q.minPrice! * 100);
    if (q.maxPrice !== undefined) cards = cards.filter((c) => c.minPricePaise! <= q.maxPrice! * 100);

    const byNewest = new Map(venues.map((v) => [v.id, v.createdAt.getTime()]));
    const score = (c: (typeof cards)[number]) => c.ratingAvg * Math.log10(10 + c.ratingCount);
    cards.sort((a, b) => {
      switch (q.sort) {
        case "rating":
          return b.ratingAvg - a.ratingAvg || b.ratingCount - a.ratingCount;
        case "price_asc":
          return a.minPricePaise! - b.minPricePaise!;
        case "price_desc":
          return b.minPricePaise! - a.minPricePaise!;
        case "newest":
          return byNewest.get(b.id)! - byNewest.get(a.id)!;
        default:
          return score(b) - score(a) || a.name.localeCompare(b.name);
      }
    });

    const total = cards.length;
    const start = (q.page - 1) * q.pageSize;
    res.json({ venues: cards.slice(start, start + q.pageSize), total, page: q.page, pageSize: q.pageSize, pages: Math.max(1, Math.ceil(total / q.pageSize)) });
  }),
);

async function findVisibleVenue(slug: string, user: { id: string; role: string } | undefined) {
  const venue = await prisma.venue.findUnique({ where: { slug } });
  if (!venue) throw notFound("Venue not found");
  if (venue.status !== "APPROVED" && !(user && (user.role === "ADMIN" || user.id === venue.ownerId))) {
    throw notFound("Venue not found");
  }
  return venue;
}

venuesRouter.get(
  "/:slug",
  handler(async (req, res) => {
    const base = await findVisibleVenue(String(req.params.slug), req.user);
    const v = await prisma.venue.findUniqueOrThrow({
      where: { id: base.id },
      include: {
        photos: { orderBy: { sortOrder: "asc" } },
        openingHours: { orderBy: { dayOfWeek: "asc" } },
        courts: {
          where: { active: true },
          include: { sport: { select: { slug: true, name: true } }, pricingRules: true },
          orderBy: [{ sport: { name: "asc" } }, { name: "asc" }],
        },
        owner: { select: { name: true } },
      },
    });
    res.json({
      venue: {
        id: v.id,
        slug: v.slug,
        name: v.name,
        description: v.description,
        addressLine: v.addressLine,
        city: v.city,
        state: v.state,
        pincode: v.pincode,
        latitude: v.latitude,
        longitude: v.longitude,
        phone: v.phone,
        timezone: v.timezone,
        amenities: v.amenities,
        rules: v.rules,
        status: v.status,
        freeCancellationHours: v.freeCancellationHours,
        lateCancelRefundPct: v.lateCancelRefundPct,
        ratingAvg: Math.round(v.ratingAvg * 10) / 10,
        ratingCount: v.ratingCount,
        photos: v.photos.map((p) => ({ id: p.id, url: p.url, alt: p.alt, credit: p.credit })),
        openingHours: v.openingHours.map((h) => ({ dayOfWeek: h.dayOfWeek, opensAt: h.opensAt, closesAt: h.closesAt })),
        courts: v.courts.map((c) => ({ id: c.id, name: c.name, sport: c.sport, slotMinutes: c.slotMinutes, basePricePaise: c.basePricePaise })),
        sports: sportsOf(v),
        minPricePaise: minPrice(v),
        hostName: v.owner.name,
        bookingWindowDays: BOOKING_WINDOW_DAYS,
        today: todayIn(v.timezone),
      },
    });
  }),
);

venuesRouter.get(
  "/:slug/availability",
  handler(async (req, res) => {
    const venue = await findVisibleVenue(String(req.params.slug), req.user);
    const { date, sport } = z.object({ date: z.string(), sport: z.string().max(40).optional() }).parse(req.query);
    if (!isValidDateString(date)) throw badRequest("Choose a valid date");
    const today = todayIn(venue.timezone);
    if (date < today) throw badRequest("That date has already passed");
    if (date > addDays(today, BOOKING_WINDOW_DAYS)) throw badRequest(`You can book up to ${BOOKING_WINDOW_DAYS} days ahead`);
    await expireStaleHolds();
    const courts = await venueAvailability(venue, date, { sportSlug: sport });
    res.json({ date, courts });
  }),
);
