import { Router } from "express";
import { z } from "zod";
import { gameSchema } from "../../shared/schemas.js";
import type { GameCard, GameDetail } from "../../shared/types.js";
import { prisma } from "../db.js";
import type { Prisma, User } from "../generated/prisma/client.js";
import { handler } from "../lib/async.js";
import { requireAuth } from "../lib/auth.js";
import { badRequest, forbidden, notFound } from "../lib/errors.js";
import { escapeHtml, sendMail } from "../lib/mailer.js";
import { isValidDateString, localToUtc } from "../services/time.js";

export const gamesRouter = Router();

const TZ = "Asia/Kolkata";
const MIN_LEAD_MINUTES = 30;
const MAX_DAYS_AHEAD = 60;
const MAX_OPEN_HOSTED = 5;

const cardInclude = {
  sport: { select: { slug: true, name: true } },
  venue: { select: { slug: true, name: true, addressLine: true, city: true } },
  host: { select: { name: true } },
  _count: { select: { participants: true } },
} satisfies Prisma.EventInclude;

type EventWithCard = Prisma.EventGetPayload<{ include: typeof cardInclude }>;

/** First name and initial only, for privacy. */
export function shortName(name: string): string {
  const [first, last] = name.trim().split(/\s+/);
  return last ? `${first} ${last.charAt(0)}.` : (first ?? "");
}

function toCard(e: EventWithCard): GameCard {
  return {
    id: e.id,
    title: e.title,
    sport: e.sport,
    city: e.city,
    place: e.venue ? `${e.venue.name}, ${e.venue.addressLine}` : e.addressText,
    venue: e.venue ? { slug: e.venue.slug, name: e.venue.name } : null,
    startsAt: e.startsAt.toISOString(),
    endsAt: e.endsAt.toISOString(),
    maxPlayers: e.maxPlayers,
    playerCount: e._count.participants,
    skillLevel: e.skillLevel,
    feePaise: e.feePaise,
    status: e.status,
    hostName: shortName(e.host.name),
  };
}

gamesRouter.get(
  "/",
  handler(async (req, res) => {
    const q = z
      .object({
        city: z.string().trim().max(60).optional(),
        sport: z.string().trim().max(40).optional(),
        skill: z.enum(["ANY", "BEGINNER", "INTERMEDIATE", "ADVANCED"]).optional(),
        page: z.coerce.number().int().min(1).max(200).default(1),
      })
      .parse(req.query);
    const where: Prisma.EventWhereInput = { status: { in: ["OPEN", "FULL"] }, startsAt: { gt: new Date() } };
    if (q.city) where.city = { equals: q.city, mode: "insensitive" };
    if (q.sport) where.sport = { slug: q.sport };
    if (q.skill && q.skill !== "ANY") where.skillLevel = { in: [q.skill, "ANY"] };
    const [rows, total] = await Promise.all([
      prisma.event.findMany({ where, include: cardInclude, orderBy: { startsAt: "asc" }, skip: (q.page - 1) * 12, take: 12 }),
      prisma.event.count({ where }),
    ]);
    res.json({ games: rows.map(toCard), total, page: q.page, pages: Math.max(1, Math.ceil(total / 12)) });
  }),
);

gamesRouter.get(
  "/mine",
  requireAuth,
  handler(async (req, res) => {
    const rows = await prisma.event.findMany({
      where: { participants: { some: { userId: req.user!.id } }, endsAt: { gt: new Date(Date.now() - 7 * 86400000) } },
      include: cardInclude,
      orderBy: { startsAt: "asc" },
      take: 50,
    });
    res.json({ games: rows.map((e) => ({ ...toCard(e), isHost: e.hostId === req.user!.id })) });
  }),
);

async function loadDetail(id: string, user: User | undefined): Promise<GameDetail> {
  const e = await prisma.event.findUnique({
    where: { id },
    include: {
      ...cardInclude,
      host: { select: { name: true, phone: true } },
      participants: { include: { user: { select: { id: true, name: true } } }, orderBy: { joinedAt: "asc" } },
    },
  });
  if (!e) throw notFound("Game not found");
  const joined = !!user && e.participants.some((p) => p.userId === user.id);
  const isHost = !!user && e.hostId === user.id;
  return {
    ...toCard(e),
    description: e.description,
    latitude: e.latitude,
    longitude: e.longitude,
    players: e.participants.map((p) => ({ name: shortName(p.user.name), isHost: p.userId === e.hostId })),
    isHost,
    joined,
    hostPhone: joined && !isHost ? e.host.phone : null,
  };
}

gamesRouter.get(
  "/:id",
  handler(async (req, res) => {
    res.json({ game: await loadDetail(String(req.params.id), req.user) });
  }),
);

gamesRouter.post(
  "/",
  requireAuth,
  handler(async (req, res) => {
    const input = gameSchema.parse(req.body);
    const sport = await prisma.sport.findUnique({ where: { slug: input.sportSlug } });
    if (!sport) throw badRequest("Unknown sport", { sportSlug: "Choose a sport" });
    if (!isValidDateString(input.date)) throw badRequest("Choose a valid date", { date: "Choose a valid date" });

    let place: { venueId: string | null; addressText: string; city: string; latitude: number | null; longitude: number | null };
    let tz = TZ;
    if (input.venueId) {
      const venue = await prisma.venue.findFirst({ where: { id: input.venueId, status: "APPROVED" } });
      if (!venue) throw badRequest("That venue isn't available", { venueId: "Choose a venue from the list" });
      tz = venue.timezone;
      place = { venueId: venue.id, addressText: `${venue.name}, ${venue.addressLine}`, city: venue.city, latitude: venue.latitude, longitude: venue.longitude };
    } else {
      place = { venueId: null, addressText: input.addressText!, city: input.city!, latitude: null, longitude: null };
    }

    const [h, m] = input.startTime.split(":").map(Number) as [number, number];
    const startsAt = localToUtc(input.date, h * 60 + m, tz);
    const endsAt = new Date(startsAt.getTime() + input.durationMinutes * 60000);
    const now = Date.now();
    if (startsAt.getTime() < now + MIN_LEAD_MINUTES * 60000) throw badRequest("Pick a start time at least 30 minutes from now", { startTime: "Pick a later time" });
    if (startsAt.getTime() > now + MAX_DAYS_AHEAD * 86400000) throw badRequest(`Games can be posted up to ${MAX_DAYS_AHEAD} days ahead`, { date: "Pick an earlier date" });

    const hosting = await prisma.event.count({ where: { hostId: req.user!.id, status: { in: ["OPEN", "FULL"] }, startsAt: { gt: new Date() } } });
    if (hosting >= MAX_OPEN_HOSTED) throw badRequest(`You can host up to ${MAX_OPEN_HOSTED} upcoming games at a time`);

    const e = await prisma.event.create({
      data: {
        hostId: req.user!.id,
        sportId: sport.id,
        title: input.title,
        description: input.description,
        ...place,
        startsAt,
        endsAt,
        maxPlayers: input.maxPlayers,
        skillLevel: input.skillLevel,
        feePaise: Math.round(input.feeRupees * 100),
        participants: { create: [{ userId: req.user!.id }] },
      },
    });
    res.status(201).json({ game: await loadDetail(e.id, req.user) });
  }),
);

gamesRouter.post(
  "/:id/join",
  requireAuth,
  handler(async (req, res) => {
    const id = String(req.params.id);
    const userId = req.user!.id;
    await prisma.$transaction(async (tx) => {
      // Lock the game row so two people can't take the last spot at once.
      const locked = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "Event" WHERE id = ${id} FOR UPDATE`;
      if (locked.length === 0) throw notFound("Game not found");
      const e = await tx.event.findUniqueOrThrow({ where: { id }, include: { _count: { select: { participants: true } } } });
      if (e.status === "CANCELLED") throw badRequest("This game was cancelled");
      if (e.startsAt <= new Date()) throw badRequest("This game has already started");
      if (await tx.eventParticipant.findUnique({ where: { eventId_userId: { eventId: id, userId } } })) throw badRequest("You've already joined this game");
      if (e._count.participants >= e.maxPlayers) throw badRequest("This game is full");
      await tx.eventParticipant.create({ data: { eventId: id, userId } });
      if (e._count.participants + 1 >= e.maxPlayers) await tx.event.update({ where: { id }, data: { status: "FULL" } });
    });
    res.json({ game: await loadDetail(id, req.user) });
  }),
);

gamesRouter.post(
  "/:id/leave",
  requireAuth,
  handler(async (req, res) => {
    const id = String(req.params.id);
    const userId = req.user!.id;
    await prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "Event" WHERE id = ${id} FOR UPDATE`;
      if (locked.length === 0) throw notFound("Game not found");
      const e = await tx.event.findUniqueOrThrow({ where: { id } });
      if (e.hostId === userId) throw badRequest("You're hosting this game. Cancel it instead.");
      if (e.startsAt <= new Date()) throw badRequest("This game has already started");
      const del = await tx.eventParticipant.deleteMany({ where: { eventId: id, userId } });
      if (del.count === 0) throw badRequest("You haven't joined this game");
      if (e.status === "FULL") await tx.event.update({ where: { id }, data: { status: "OPEN" } });
    });
    res.json({ game: await loadDetail(id, req.user) });
  }),
);

gamesRouter.post(
  "/:id/cancel",
  requireAuth,
  handler(async (req, res) => {
    const id = String(req.params.id);
    const e = await prisma.event.findUnique({ where: { id }, include: { participants: { include: { user: { select: { id: true, name: true, email: true } } } } } });
    if (!e) throw notFound("Game not found");
    if (e.hostId !== req.user!.id && req.user!.role !== "ADMIN") throw forbidden();
    if (e.status === "CANCELLED") throw badRequest("This game is already cancelled");
    if (e.startsAt <= new Date()) throw badRequest("This game has already started");
    await prisma.event.update({ where: { id }, data: { status: "CANCELLED" } });
    const when = e.startsAt.toLocaleString("en-IN", { timeZone: TZ, dateStyle: "medium", timeStyle: "short" });
    await Promise.all(
      e.participants
        .filter((p) => p.userId !== req.user!.id)
        .map((p) =>
          sendMail({
            to: p.user.email,
            subject: `Game cancelled: ${e.title}`,
            text: `Hi ${p.user.name},\n\nThe game "${e.title}" on ${when} has been cancelled by the host.\n\nFind another game at Catch Your Table.\n\nCatch Your Table`,
            html: `<p>Hi ${escapeHtml(p.user.name)},</p><p>The game <strong>${escapeHtml(e.title)}</strong> on ${escapeHtml(when)} has been cancelled by the host.</p><p>Find another game at Catch Your Table.</p><p>Catch Your Table</p>`,
          }).catch((err) => console.error("game cancel email failed", err)),
        ),
    );
    res.json({ game: await loadDetail(id, req.user) });
  }),
);
