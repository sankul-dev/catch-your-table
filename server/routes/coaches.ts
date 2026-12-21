import { randomUUID } from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import { coachProfileSchema, coachRequestSchema } from "../../shared/schemas.js";
import type { CoachCard, CoachDetail, CoachRequestView } from "../../shared/types.js";
import { prisma } from "../db.js";
import type { Prisma } from "../generated/prisma/client.js";
import { handler } from "../lib/async.js";
import { requireAuth } from "../lib/auth.js";
import { badRequest, notFound } from "../lib/errors.js";
import { escapeHtml, sendMail } from "../lib/mailer.js";
import { slugify } from "../services/venues.js";
import { shortName } from "./games.js";

export const coachesRouter = Router();

const MAX_PENDING_PER_PLAYER = 5;

type TrainerWithUser = Prisma.TrainerGetPayload<{ include: { user: { select: { name: true } } } }>;

async function sportRefs(slugs: string[]) {
  const sports = await prisma.sport.findMany({ where: { slug: { in: slugs } }, select: { slug: true, name: true } });
  return slugs.map((s) => sports.find((x) => x.slug === s)).filter((x): x is { slug: string; name: string } => !!x);
}

async function toCard(t: TrainerWithUser): Promise<CoachCard> {
  return {
    slug: t.slug,
    name: t.user.name,
    headline: t.headline,
    sports: await sportRefs(t.sports),
    city: t.city,
    hourlyRatePaise: t.hourlyRatePaise,
    experienceYears: t.experienceYears,
    photoUrl: t.photoUrl,
  };
}

coachesRouter.get(
  "/",
  handler(async (req, res) => {
    const q = z
      .object({ city: z.string().trim().max(60).optional(), sport: z.string().trim().max(40).optional(), page: z.coerce.number().int().min(1).max(200).default(1) })
      .parse(req.query);
    const where: Prisma.TrainerWhereInput = { approved: true, user: { disabled: false } };
    if (q.city) where.city = { equals: q.city, mode: "insensitive" };
    if (q.sport) where.sports = { has: q.sport };
    const [rows, total] = await Promise.all([
      prisma.trainer.findMany({ where, include: { user: { select: { name: true } } }, orderBy: [{ experienceYears: "desc" }, { createdAt: "asc" }], skip: (q.page - 1) * 12, take: 12 }),
      prisma.trainer.count({ where }),
    ]);
    res.json({ coaches: await Promise.all(rows.map(toCard)), total, page: q.page, pages: Math.max(1, Math.ceil(total / 12)) });
  }),
);

// ----- The signed-in user's own coach profile -----

coachesRouter.get(
  "/me/profile",
  requireAuth,
  handler(async (req, res) => {
    const t = await prisma.trainer.findUnique({ where: { userId: req.user!.id } });
    res.json({
      profile: t
        ? {
            slug: t.slug,
            headline: t.headline,
            bio: t.bio,
            sports: t.sports,
            city: t.city,
            hourlyRatePaise: t.hourlyRatePaise,
            experienceYears: t.experienceYears,
            certifications: t.certifications,
            photoUrl: t.photoUrl,
            approved: t.approved,
          }
        : null,
    });
  }),
);

coachesRouter.put(
  "/me/profile",
  requireAuth,
  handler(async (req, res) => {
    const input = coachProfileSchema.parse(req.body);
    const sports = await prisma.sport.findMany({ where: { slug: { in: input.sports } }, select: { slug: true } });
    if (sports.length !== new Set(input.sports).size) throw badRequest("Choose sports from the list", { sports: "Choose sports from the list" });
    const data = {
      headline: input.headline,
      bio: input.bio,
      sports: [...new Set(input.sports)],
      city: input.city,
      hourlyRatePaise: Math.round(input.hourlyRate * 100),
      experienceYears: input.experienceYears,
      certifications: input.certifications,
      photoUrl: input.photoUrl ?? null,
    };
    const existing = await prisma.trainer.findUnique({ where: { userId: req.user!.id } });
    if (existing) {
      await prisma.trainer.update({ where: { id: existing.id }, data });
    } else {
      let slug = slugify(`${req.user!.name} ${input.city}`) || "coach";
      if (await prisma.trainer.findUnique({ where: { slug } })) slug = `${slug}-${randomUUID().slice(0, 6)}`;
      await prisma.trainer.create({ data: { ...data, userId: req.user!.id, slug, approved: false } });
    }
    res.json({ ok: true, created: !existing });
  }),
);

function requestView(r: Prisma.TrainerRequestGetPayload<{ include: { user: true; trainer: { include: { user: true } } } }>, viewer: "coach" | "player"): CoachRequestView {
  const share = r.status === "ACCEPTED";
  return {
    id: r.id,
    status: r.status,
    message: r.message,
    preferredAt: r.preferredAt?.toISOString() ?? null,
    createdAt: r.createdAt.toISOString(),
    coach: { slug: r.trainer.slug, name: r.trainer.user.name, email: share ? r.trainer.user.email : null, phone: share ? r.trainer.user.phone : null },
    player: {
      name: viewer === "coach" && !share ? shortName(r.user.name) : r.user.name,
      email: share ? r.user.email : null,
      phone: share ? r.user.phone : null,
    },
  };
}

const requestInclude = { user: true, trainer: { include: { user: true } } } as const;

coachesRouter.get(
  "/me/requests",
  requireAuth,
  handler(async (req, res) => {
    const t = await prisma.trainer.findUnique({ where: { userId: req.user!.id } });
    if (!t) {
      res.json({ requests: [] });
      return;
    }
    const rows = await prisma.trainerRequest.findMany({ where: { trainerId: t.id }, include: requestInclude, orderBy: { createdAt: "desc" }, take: 100 });
    res.json({ requests: rows.map((r) => requestView(r, "coach")) });
  }),
);

coachesRouter.get(
  "/me/sent",
  requireAuth,
  handler(async (req, res) => {
    const rows = await prisma.trainerRequest.findMany({ where: { userId: req.user!.id }, include: requestInclude, orderBy: { createdAt: "desc" }, take: 100 });
    res.json({ requests: rows.map((r) => requestView(r, "player")) });
  }),
);

coachesRouter.patch(
  "/requests/:id",
  requireAuth,
  handler(async (req, res) => {
    const { status } = z.object({ status: z.enum(["ACCEPTED", "DECLINED", "CANCELLED"]) }).parse(req.body);
    const r = await prisma.trainerRequest.findUnique({ where: { id: String(req.params.id) }, include: requestInclude });
    if (!r) throw notFound("Request not found");
    const isCoach = r.trainer.userId === req.user!.id;
    const isPlayer = r.userId === req.user!.id;
    if (status === "CANCELLED" ? !isPlayer : !isCoach) throw isCoach || isPlayer ? badRequest("You can't make that change") : notFound("Request not found");
    if (r.status !== "PENDING") throw badRequest("This request has already been answered");
    const updated = await prisma.trainerRequest.update({ where: { id: r.id }, data: { status }, include: requestInclude });
    if (status !== "CANCELLED") {
      const accepted = status === "ACCEPTED";
      const contact = [updated.trainer.user.email, updated.trainer.user.phone].filter(Boolean).join(", ");
      const text = accepted
        ? `${updated.trainer.user.name} accepted your coaching request. Contact them at ${contact} to arrange your first session.`
        : `${updated.trainer.user.name} can't take on your coaching request right now. You can browse other coaches on Catch Your Table.`;
      await sendMail({
        to: updated.user.email,
        subject: accepted ? "Your coaching request was accepted" : "Update on your coaching request",
        text: `Hi ${updated.user.name},\n\n${text}\n\nCatch Your Table`,
        html: `<p>Hi ${escapeHtml(updated.user.name)},</p><p>${escapeHtml(text)}</p><p>Catch Your Table</p>`,
      }).catch((err) => console.error("coach request email failed", err));
    }
    res.json({ request: requestView(updated, isCoach ? "coach" : "player") });
  }),
);

// ----- Public coach pages -----

coachesRouter.get(
  "/:slug",
  handler(async (req, res) => {
    const t = await prisma.trainer.findUnique({ where: { slug: String(req.params.slug) }, include: { user: { select: { name: true, disabled: true } } } });
    const isSelf = !!req.user && t?.userId === req.user.id;
    if (!t || ((!t.approved || t.user.disabled) && !isSelf && req.user?.role !== "ADMIN")) throw notFound("Coach not found");
    const detail: CoachDetail = { ...(await toCard(t)), bio: t.bio, certifications: t.certifications, isSelf };
    res.json({ coach: detail, approved: t.approved });
  }),
);

coachesRouter.post(
  "/:slug/requests",
  requireAuth,
  handler(async (req, res) => {
    const input = coachRequestSchema.parse(req.body);
    const t = await prisma.trainer.findUnique({ where: { slug: String(req.params.slug) }, include: { user: true } });
    if (!t || !t.approved || t.user.disabled) throw notFound("Coach not found");
    if (t.userId === req.user!.id) throw badRequest("You can't send a request to yourself");
    if (input.preferredAt && new Date(input.preferredAt).getTime() < Date.now()) throw badRequest("Pick a time in the future", { preferredAt: "Pick a time in the future" });
    const pendingHere = await prisma.trainerRequest.count({ where: { trainerId: t.id, userId: req.user!.id, status: "PENDING" } });
    if (pendingHere > 0) throw badRequest("You already have a request waiting for this coach");
    const pending = await prisma.trainerRequest.count({ where: { userId: req.user!.id, status: "PENDING" } });
    if (pending >= MAX_PENDING_PER_PLAYER) throw badRequest(`You can have up to ${MAX_PENDING_PER_PLAYER} requests waiting at a time`);
    const r = await prisma.trainerRequest.create({
      data: { trainerId: t.id, userId: req.user!.id, message: input.message, preferredAt: input.preferredAt ? new Date(input.preferredAt) : null },
      include: requestInclude,
    });
    await sendMail({
      to: t.user.email,
      subject: "New coaching request",
      text: `Hi ${t.user.name},\n\n${shortName(req.user!.name)} sent you a coaching request:\n\n"${input.message}"\n\nAccept or decline it from your coach dashboard on Catch Your Table.\n\nCatch Your Table`,
      html: `<p>Hi ${escapeHtml(t.user.name)},</p><p>${escapeHtml(shortName(req.user!.name))} sent you a coaching request:</p><blockquote>${escapeHtml(input.message)}</blockquote><p>Accept or decline it from your coach dashboard on Catch Your Table.</p><p>Catch Your Table</p>`,
    }).catch((err) => console.error("coach request email failed", err));
    res.status(201).json({ request: requestView(r, "player") });
  }),
);
