import { randomUUID } from "node:crypto";
import express, { Router } from "express";
import { z } from "zod";
import { courtSchema, openingHoursSchema, photoSchema, pricingRulesSchema, venueSchema } from "../../shared/schemas.js";
import { prisma } from "../db.js";
import { env } from "../env.js";
import type { User } from "../generated/prisma/client.js";
import { handler } from "../lib/async.js";
import { requireRole } from "../lib/auth.js";
import { HttpError, badRequest, forbidden, notFound } from "../lib/errors.js";
import { slugify, toVenueCard, venueCardInclude } from "../services/venues.js";
import type { Prisma } from "../generated/prisma/client.js";
import { venueAvailability } from "../services/availability.js";
import { createOwnerBooking, expireStaleHolds } from "../services/bookings.js";
import { isValidDateString, localToUtc, utcToLocal } from "../services/time.js";

export const ownerRouter = Router();
ownerRouter.use(requireRole("OWNER", "ADMIN"));

const MAX_PHOTOS = 12;
const MAX_COURTS = 40;

async function ownedVenue(id: string, user: User) {
  const venue = await prisma.venue.findUnique({ where: { id } });
  if (!venue) throw notFound("Venue not found");
  if (venue.ownerId !== user.id && user.role !== "ADMIN") throw forbidden();
  return venue;
}

async function ownedCourt(courtId: string, user: User) {
  const court = await prisma.court.findUnique({ where: { id: courtId }, include: { venue: true } });
  if (!court) throw notFound("Court not found");
  if (court.venue.ownerId !== user.id && user.role !== "ADMIN") throw forbidden();
  return court;
}

async function uniqueSlug(name: string, city: string): Promise<string> {
  const base = slugify(`${name} ${city}`);
  for (let i = 0; i < 50; i++) {
    const slug = i === 0 ? base : `${base}-${i + 1}`;
    if (!(await prisma.venue.findUnique({ where: { slug }, select: { id: true } }))) return slug;
  }
  return `${base}-${randomUUID().slice(0, 6)}`;
}

async function fullVenue(id: string) {
  const v = await prisma.venue.findUniqueOrThrow({
    where: { id },
    include: {
      photos: { orderBy: { sortOrder: "asc" } },
      openingHours: { orderBy: { dayOfWeek: "asc" } },
      courts: { include: { sport: { select: { slug: true, name: true } }, pricingRules: { orderBy: [{ dayOfWeek: "asc" }, { startMinute: "asc" }] } }, orderBy: { createdAt: "asc" } },
    },
  });
  return {
    ...v,
    createdAt: v.createdAt.toISOString(),
    updatedAt: v.updatedAt.toISOString(),
    courts: v.courts.map((c) => ({ ...c, createdAt: c.createdAt.toISOString() })),
    photos: v.photos.map((p) => ({ id: p.id, url: p.url, alt: p.alt, credit: p.credit, sortOrder: p.sortOrder })),
  };
}

ownerRouter.get(
  "/venues",
  handler(async (req, res) => {
    const where = req.user!.role === "ADMIN" && req.query.all === "1" ? {} : { ownerId: req.user!.id };
    const venues = await prisma.venue.findMany({ where, include: venueCardInclude, orderBy: { createdAt: "desc" } });
    res.json({ venues: venues.map((v) => ({ ...toVenueCard(v), rejectionReason: v.rejectionReason, courtCount: v.courts.length })) });
  }),
);

ownerRouter.post(
  "/venues",
  handler(async (req, res) => {
    const input = venueSchema.parse(req.body);
    const count = await prisma.venue.count({ where: { ownerId: req.user!.id } });
    if (count >= 20) throw badRequest("You've reached the limit of 20 venues. Contact support to add more.");
    const venue = await prisma.venue.create({
      data: {
        ...input,
        phone: input.phone ?? null,
        ownerId: req.user!.id,
        slug: await uniqueSlug(input.name, input.city),
        openingHours: { create: [0, 1, 2, 3, 4, 5, 6].map((d) => ({ dayOfWeek: d, opensAt: 6 * 60, closesAt: 23 * 60 })) },
      },
    });
    res.status(201).json({ venue: await fullVenue(venue.id) });
  }),
);

ownerRouter.get(
  "/venues/:id",
  handler(async (req, res) => {
    const v = await ownedVenue(String(req.params.id), req.user!);
    res.json({ venue: await fullVenue(v.id) });
  }),
);

ownerRouter.patch(
  "/venues/:id",
  handler(async (req, res) => {
    const v = await ownedVenue(String(req.params.id), req.user!);
    const input = venueSchema.parse(req.body);
    await prisma.venue.update({ where: { id: v.id }, data: { ...input, phone: input.phone ?? null } });
    res.json({ venue: await fullVenue(v.id) });
  }),
);

ownerRouter.put(
  "/venues/:id/hours",
  handler(async (req, res) => {
    const v = await ownedVenue(String(req.params.id), req.user!);
    const days = openingHoursSchema.parse(req.body.days);
    await prisma.$transaction([
      prisma.openingHours.deleteMany({ where: { venueId: v.id } }),
      prisma.openingHours.createMany({
        data: days.filter((d) => !d.closed).map((d) => ({ venueId: v.id, dayOfWeek: d.dayOfWeek, opensAt: d.opensAt, closesAt: d.closesAt })),
      }),
    ]);
    res.json({ venue: await fullVenue(v.id) });
  }),
);

ownerRouter.post(
  "/venues/:id/courts",
  handler(async (req, res) => {
    const v = await ownedVenue(String(req.params.id), req.user!);
    const input = courtSchema.parse(req.body);
    if ((await prisma.court.count({ where: { venueId: v.id } })) >= MAX_COURTS) throw badRequest(`A venue can have at most ${MAX_COURTS} courts`);
    const sport = await prisma.sport.findUnique({ where: { slug: input.sportSlug } });
    if (!sport) throw badRequest("Unknown sport", { sportSlug: "Choose a sport" });
    await prisma.court.create({
      data: { venueId: v.id, sportId: sport.id, name: input.name, slotMinutes: input.slotMinutes, basePricePaise: input.basePrice, active: input.active },
    });
    res.status(201).json({ venue: await fullVenue(v.id) });
  }),
);

ownerRouter.patch(
  "/courts/:courtId",
  handler(async (req, res) => {
    const court = await ownedCourt(String(req.params.courtId), req.user!);
    const input = courtSchema.parse(req.body);
    const sport = await prisma.sport.findUnique({ where: { slug: input.sportSlug } });
    if (!sport) throw badRequest("Unknown sport", { sportSlug: "Choose a sport" });
    if (input.slotMinutes !== court.slotMinutes) {
      const future = await prisma.bookingSlot.count({ where: { courtId: court.id, active: true, startsAt: { gt: new Date() } } });
      if (future > 0) throw badRequest("You can't change the slot length while the court has upcoming bookings");
    }
    await prisma.court.update({
      where: { id: court.id },
      data: { name: input.name, sportId: sport.id, slotMinutes: input.slotMinutes, basePricePaise: input.basePrice, active: input.active },
    });
    res.json({ venue: await fullVenue(court.venueId) });
  }),
);

ownerRouter.delete(
  "/courts/:courtId",
  handler(async (req, res) => {
    const court = await ownedCourt(String(req.params.courtId), req.user!);
    const future = await prisma.bookingSlot.count({ where: { courtId: court.id, active: true, startsAt: { gt: new Date() } } });
    if (future > 0) throw badRequest("This court has upcoming bookings. Cancel them first or mark the court inactive.");
    const anyHistory = await prisma.bookingSlot.count({ where: { courtId: court.id } });
    if (anyHistory > 0) {
      // Keep history intact: hide the court instead of deleting it.
      await prisma.court.update({ where: { id: court.id }, data: { active: false } });
    } else {
      await prisma.court.delete({ where: { id: court.id } });
    }
    res.json({ venue: await fullVenue(court.venueId) });
  }),
);

ownerRouter.put(
  "/courts/:courtId/pricing",
  handler(async (req, res) => {
    const court = await ownedCourt(String(req.params.courtId), req.user!);
    const rules = pricingRulesSchema.parse(req.body.rules);
    await prisma.$transaction([
      prisma.pricingRule.deleteMany({ where: { courtId: court.id } }),
      prisma.pricingRule.createMany({
        data: rules.map((r) => ({ courtId: court.id, dayOfWeek: r.dayOfWeek, startMinute: r.startMinute, endMinute: r.endMinute, pricePaise: r.price })),
      }),
    ]);
    res.json({ venue: await fullVenue(court.venueId) });
  }),
);

ownerRouter.post(
  "/venues/:id/photos",
  handler(async (req, res) => {
    const v = await ownedVenue(String(req.params.id), req.user!);
    const input = photoSchema.parse(req.body);
    const count = await prisma.venuePhoto.count({ where: { venueId: v.id } });
    if (count >= MAX_PHOTOS) throw badRequest(`A venue can have at most ${MAX_PHOTOS} photos`);
    await prisma.venuePhoto.create({ data: { venueId: v.id, url: input.url, alt: input.alt || v.name, credit: input.credit ?? null, sortOrder: count } });
    res.status(201).json({ venue: await fullVenue(v.id) });
  }),
);

ownerRouter.delete(
  "/photos/:photoId",
  handler(async (req, res) => {
    const photo = await prisma.venuePhoto.findUnique({ where: { id: String(req.params.photoId) } });
    if (!photo) throw notFound("Photo not found");
    const v = await ownedVenue(photo.venueId, req.user!);
    await prisma.venuePhoto.delete({ where: { id: photo.id } });
    res.json({ venue: await fullVenue(v.id) });
  }),
);

ownerRouter.put(
  "/venues/:id/photos/order",
  handler(async (req, res) => {
    const v = await ownedVenue(String(req.params.id), req.user!);
    const { ids } = z.object({ ids: z.array(z.string()).max(MAX_PHOTOS) }).parse(req.body);
    const existing = await prisma.venuePhoto.findMany({ where: { venueId: v.id }, select: { id: true } });
    const set = new Set(existing.map((p) => p.id));
    if (ids.length !== set.size || !ids.every((id) => set.has(id))) throw badRequest("Photo list doesn't match this venue");
    await prisma.$transaction(ids.map((id, i) => prisma.venuePhoto.update({ where: { id }, data: { sortOrder: i } })));
    res.json({ venue: await fullVenue(v.id) });
  }),
);

/** What's still missing before a venue can go live. */
export function submissionProblems(v: Awaited<ReturnType<typeof fullVenue>>): string[] {
  const problems: string[] = [];
  if (!v.courts.some((c) => c.active)) problems.push("Add at least one active court");
  if (v.photos.length === 0) problems.push("Add at least one photo");
  if (v.latitude === null || v.longitude === null) problems.push("Set the venue's location on the map");
  if (v.openingHours.length === 0) problems.push("Open the venue on at least one day");
  if (v.description.trim().length < 30) problems.push("Write a description of at least 30 characters");
  return problems;
}

ownerRouter.post(
  "/venues/:id/submit",
  handler(async (req, res) => {
    const v = await ownedVenue(String(req.params.id), req.user!);
    if (v.status === "APPROVED") throw badRequest("This venue is already live");
    if (v.status === "SUSPENDED") throw badRequest("This venue is suspended. Contact support.");
    const full = await fullVenue(v.id);
    const problems = submissionProblems(full);
    if (problems.length) throw new HttpError(400, "INCOMPLETE", `Before submitting: ${problems.join("; ")}.`);
    await prisma.venue.update({ where: { id: v.id }, data: { status: "PENDING_REVIEW", rejectionReason: null } });
    res.json({ venue: await fullVenue(v.id) });
  }),
);

// Image upload to Vercel Blob. The browser sends the raw file body.
const ALLOWED_IMAGE_TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
export const UPLOAD_MAX_BYTES = 4 * 1024 * 1024;

ownerRouter.post(
  "/uploads",
  express.raw({ type: Object.keys(ALLOWED_IMAGE_TYPES), limit: UPLOAD_MAX_BYTES }),
  handler(async (req, res) => {
    const token = env().BLOB_READ_WRITE_TOKEN;
    if (!token) throw new HttpError(503, "NOT_CONFIGURED", "Photo uploads aren't switched on yet. Paste an image link instead.");
    const type = (req.get("content-type") ?? "").split(";")[0]!.trim();
    const ext = ALLOWED_IMAGE_TYPES[type];
    if (!ext || !Buffer.isBuffer(req.body) || req.body.length === 0) throw badRequest("Upload a JPG, PNG or WebP image under 4 MB");
    if (!looksLikeImage(req.body, ext)) throw badRequest("That file isn't a valid image");
    const { put } = await import("@vercel/blob");
    const blob = await put(`venues/${req.user!.id}/${randomUUID()}.${ext}`, req.body, { access: "public", contentType: type, token });
    res.status(201).json({ url: blob.url });
  }),
);

function looksLikeImage(buf: Buffer, ext: string): boolean {
  if (ext === "jpg") return buf[0] === 0xff && buf[1] === 0xd8;
  if (ext === "png") return buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  if (ext === "webp") return buf.subarray(0, 4).toString() === "RIFF" && buf.subarray(8, 12).toString() === "WEBP";
  return false;
}


// ---------- Calendar, walk-ins, bookings and earnings ----------

ownerRouter.get(
  "/venues/:id/calendar",
  handler(async (req, res) => {
    const v = await ownedVenue(String(req.params.id), req.user!);
    const { date } = z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }).parse(req.query);
    if (!isValidDateString(date)) throw badRequest("Choose a valid date");
    await expireStaleHolds();
    const courts = await venueAvailability(v, date);
    const dayStart = localToUtc(date, 0, v.timezone);
    const dayEnd = localToUtc(date, 1440, v.timezone);
    const slots = await prisma.bookingSlot.findMany({
      where: { court: { venueId: v.id }, active: true, startsAt: { lt: dayEnd }, endsAt: { gt: dayStart } },
      include: { booking: { select: { id: true, code: true, source: true, status: true, note: true, user: { select: { name: true, phone: true } } } } },
    });
    res.json({
      date,
      courts: courts.map((c) => ({
        ...c,
        slots: c.slots.map((s) => {
          const b = slots.find((x) => x.courtId === c.courtId && x.startsAt.toISOString() < s.end && x.endsAt.toISOString() > s.start);
          return {
            ...s,
            booking: b
              ? { id: b.booking.id, code: b.booking.code, source: b.booking.source, status: b.booking.status, note: b.booking.note, playerName: b.booking.source === "ONLINE" ? b.booking.user.name : null, playerPhone: b.booking.source === "ONLINE" ? b.booking.user.phone : null }
              : null,
          };
        }),
      })),
    });
  }),
);

const ownerBookingSchema = z.object({
  kind: z.enum(["WALK_IN", "BLOCK"]),
  note: z.string().trim().max(200).optional(),
  slots: z.array(z.object({ courtId: z.string().min(1).max(40), start: z.string().datetime() })).min(1).max(24),
});

ownerRouter.post(
  "/venues/:id/bookings",
  handler(async (req, res) => {
    const v = await ownedVenue(String(req.params.id), req.user!);
    const input = ownerBookingSchema.parse(req.body);
    const b = await createOwnerBooking(req.user!.id, v.id, input.slots, input.kind, input.note?.trim() || null);
    res.status(201).json({ booking: { id: b.id, code: b.code } });
  }),
);

ownerRouter.get(
  "/bookings",
  handler(async (req, res) => {
    const q = z
      .object({
        venueId: z.string().max(40).optional(),
        scope: z.enum(["upcoming", "past", "cancelled"]).default("upcoming"),
        page: z.coerce.number().int().min(1).max(500).default(1),
      })
      .parse(req.query);
    const venueFilter: Prisma.VenueWhereInput = req.user!.role === "ADMIN" ? {} : { ownerId: req.user!.id };
    const now = new Date();
    const where: Prisma.BookingWhereInput = { venue: venueFilter, source: { not: "BLOCK" } };
    if (q.venueId) where.venueId = q.venueId;
    if (q.scope === "upcoming") Object.assign(where, { status: "CONFIRMED", slots: { some: { endsAt: { gt: now } } } });
    else if (q.scope === "past") Object.assign(where, { status: "CONFIRMED", slots: { every: { endsAt: { lte: now } } } });
    else Object.assign(where, { status: "CANCELLED" });
    const [rows, total] = await Promise.all([
      prisma.booking.findMany({
        where,
        include: {
          venue: { select: { name: true, timezone: true } },
          user: { select: { name: true, phone: true, email: true } },
          slots: { include: { court: { select: { name: true } } }, orderBy: { startsAt: "asc" } },
        },
        orderBy: { createdAt: "desc" },
        skip: (q.page - 1) * 20,
        take: 20,
      }),
      prisma.booking.count({ where }),
    ]);
    res.json({
      bookings: rows.map((b) => ({
        id: b.id,
        code: b.code,
        status: b.status,
        source: b.source,
        totalPaise: b.totalPaise,
        platformFeePaise: b.platformFeePaise,
        note: b.note,
        createdAt: b.createdAt.toISOString(),
        venueName: b.venue.name,
        player: b.source === "ONLINE" ? { name: b.user.name, phone: b.user.phone, email: b.user.email } : null,
        slots: b.slots.map((s) => ({ courtName: s.court.name, start: s.startsAt.toISOString(), end: s.endsAt.toISOString() })),
      })),
      total,
      page: q.page,
      pages: Math.max(1, Math.ceil(total / 20)),
    });
  }),
);

ownerRouter.get(
  "/stats",
  handler(async (req, res) => {
    const q = z.object({ venueId: z.string().max(40).optional(), days: z.coerce.number().int().min(1).max(365).default(30) }).parse(req.query);
    const venueWhere: Prisma.VenueWhereInput = req.user!.role === "ADMIN" && !q.venueId ? {} : { ownerId: req.user!.role === "ADMIN" ? undefined : req.user!.id };
    if (q.venueId) await ownedVenue(q.venueId, req.user!);
    const since = new Date(Date.now() - q.days * 86400000);
    const bookings = await prisma.booking.findMany({
      where: { venue: venueWhere, ...(q.venueId ? { venueId: q.venueId } : {}), createdAt: { gte: since }, status: { in: ["CONFIRMED", "COMPLETED", "CANCELLED"] }, source: { not: "BLOCK" } },
      include: { payments: { include: { refunds: true } }, slots: { select: { startsAt: true } } },
    });
    let gross = 0;
    let refunds = 0;
    let commission = 0;
    let walkIn = 0;
    let confirmed = 0;
    let cancelled = 0;
    const byDay = new Map<string, number>();
    for (const b of bookings) {
      if (b.source === "WALK_IN") {
        if (b.status !== "CANCELLED") walkIn += b.totalPaise;
        continue;
      }
      const paid = b.payments.filter((p) => ["CAPTURED", "REFUNDED", "PARTIALLY_REFUNDED"].includes(p.status)).reduce((s, p) => s + p.amountPaise, 0);
      const refunded = b.payments.flatMap((p) => p.refunds).filter((r) => r.status !== "FAILED").reduce((s, r) => s + r.amountPaise, 0);
      if (paid === 0) continue;
      gross += paid;
      refunds += refunded;
      if (b.status === "CANCELLED") cancelled++;
      else {
        confirmed++;
        commission += b.platformFeePaise;
      }
      const day = utcToLocal(b.createdAt, "Asia/Kolkata").date;
      byDay.set(day, (byDay.get(day) ?? 0) + paid - refunded);
    }
    const series = Array.from({ length: Math.min(q.days, 90) }, (_, i) => {
      const d = utcToLocal(new Date(Date.now() - (Math.min(q.days, 90) - 1 - i) * 86400000), "Asia/Kolkata").date;
      return { date: d, netPaise: byDay.get(d) ?? 0 };
    });
    res.json({
      days: q.days,
      onlineBookings: confirmed,
      cancelledBookings: cancelled,
      grossPaise: gross,
      refundsPaise: refunds,
      commissionPaise: commission,
      payoutPaise: gross - refunds - commission,
      walkInPaise: walkIn,
      series,
    });
  }),
);
