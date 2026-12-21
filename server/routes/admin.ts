import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db.js";
import type { Prisma } from "../generated/prisma/client.js";
import { handler } from "../lib/async.js";
import { requireRole } from "../lib/auth.js";
import { badRequest, notFound } from "../lib/errors.js";
import { escapeHtml, sendMail } from "../lib/mailer.js";
import { commissionPct } from "../services/bookings.js";
import { env } from "../env.js";

export const adminRouter = Router();
adminRouter.use(requireRole("ADMIN"));

const PAGE = 20;
const pageParam = z.coerce.number().int().min(1).max(1000).default(1);
const reasonSchema = z.object({ reason: z.string().trim().min(10, "Give a reason of at least 10 characters").max(500) });

function pages(total: number) {
  return Math.max(1, Math.ceil(total / PAGE));
}

async function notify(to: string, name: string, subject: string, body: string) {
  await sendMail({
    to,
    subject,
    text: `Hi ${name},\n\n${body}\n\nCatch Your Table`,
    html: `<p>Hi ${escapeHtml(name)},</p><p>${escapeHtml(body).replace(/\n/g, "<br>")}</p><p>Catch Your Table</p>`,
  }).catch((err) => console.error("admin email failed", err));
}

// ---------- Overview ----------

adminRouter.get(
  "/overview",
  handler(async (_req, res) => {
    const since = new Date(Date.now() - 30 * 86400000);
    const [users, venuesByStatus, pendingCoaches, unreadMessages, bookings30, payments30, refunds30] = await Promise.all([
      prisma.user.groupBy({ by: ["role"], _count: { _all: true } }),
      prisma.venue.groupBy({ by: ["status"], _count: { _all: true } }),
      prisma.trainer.count({ where: { approved: false } }),
      prisma.contactMessage.count({ where: { handled: false } }),
      prisma.booking.groupBy({ by: ["status"], where: { source: "ONLINE", createdAt: { gte: since } }, _count: { _all: true }, _sum: { platformFeePaise: true } }),
      prisma.payment.aggregate({ where: { createdAt: { gte: since }, status: { in: ["CAPTURED", "REFUNDED", "PARTIALLY_REFUNDED"] } }, _sum: { amountPaise: true } }),
      prisma.refund.aggregate({ where: { createdAt: { gte: since }, status: { not: "FAILED" } }, _sum: { amountPaise: true } }),
    ]);
    const confirmed = bookings30.find((b) => b.status === "CONFIRMED");
    res.json({
      users: Object.fromEntries(users.map((u) => [u.role, u._count._all])),
      venues: Object.fromEntries(venuesByStatus.map((v) => [v.status, v._count._all])),
      pendingCoaches,
      unreadMessages,
      last30: {
        confirmedBookings: confirmed?._count._all ?? 0,
        cancelledBookings: bookings30.find((b) => b.status === "CANCELLED")?._count._all ?? 0,
        collectedPaise: payments30._sum.amountPaise ?? 0,
        refundedPaise: refunds30._sum.amountPaise ?? 0,
        commissionPaise: confirmed?._sum.platformFeePaise ?? 0,
      },
      commissionPct: await commissionPct(),
      paymentsLive: !!env().RAZORPAY_KEY_ID && !!env().RAZORPAY_KEY_SECRET,
    });
  }),
);

// ---------- Venues ----------

adminRouter.get(
  "/venues",
  handler(async (req, res) => {
    const q = z
      .object({ status: z.enum(["DRAFT", "PENDING_REVIEW", "APPROVED", "REJECTED", "SUSPENDED"]).optional(), q: z.string().trim().max(80).optional(), page: pageParam })
      .parse(req.query);
    const where: Prisma.VenueWhereInput = {};
    if (q.status) where.status = q.status;
    if (q.q) where.OR = [{ name: { contains: q.q, mode: "insensitive" } }, { city: { contains: q.q, mode: "insensitive" } }, { owner: { email: { contains: q.q, mode: "insensitive" } } }];
    const [rows, total] = await Promise.all([
      prisma.venue.findMany({
        where,
        include: { owner: { select: { name: true, email: true, phone: true } }, _count: { select: { courts: true, photos: true, bookings: true } } },
        orderBy: [{ updatedAt: "desc" }],
        skip: (q.page - 1) * PAGE,
        take: PAGE,
      }),
      prisma.venue.count({ where }),
    ]);
    res.json({
      venues: rows.map((v) => ({
        id: v.id,
        slug: v.slug,
        name: v.name,
        city: v.city,
        addressLine: v.addressLine,
        status: v.status,
        rejectionReason: v.rejectionReason,
        owner: v.owner,
        courts: v._count.courts,
        photos: v._count.photos,
        bookings: v._count.bookings,
        updatedAt: v.updatedAt.toISOString(),
      })),
      total,
      page: q.page,
      pages: pages(total),
    });
  }),
);

async function venueWithOwner(id: string) {
  const v = await prisma.venue.findUnique({ where: { id }, include: { owner: true } });
  if (!v) throw notFound("Venue not found");
  return v;
}

adminRouter.post(
  "/venues/:id/approve",
  handler(async (req, res) => {
    const v = await venueWithOwner(String(req.params.id));
    if (v.status !== "PENDING_REVIEW" && v.status !== "REJECTED") throw badRequest("Only venues waiting for review can be approved");
    await prisma.venue.update({ where: { id: v.id }, data: { status: "APPROVED", rejectionReason: null } });
    await notify(v.owner.email, v.owner.name, `${v.name} is live on Catch Your Table`, `Good news: ${v.name} has been approved. Players can now find it and book online.\n\n${env().APP_URL}/venues/${v.slug}`);
    res.json({ ok: true });
  }),
);

adminRouter.post(
  "/venues/:id/reject",
  handler(async (req, res) => {
    const { reason } = reasonSchema.parse(req.body);
    const v = await venueWithOwner(String(req.params.id));
    if (v.status !== "PENDING_REVIEW") throw badRequest("Only venues waiting for review can be rejected");
    await prisma.venue.update({ where: { id: v.id }, data: { status: "REJECTED", rejectionReason: reason } });
    await notify(v.owner.email, v.owner.name, `Changes needed for ${v.name}`, `We reviewed ${v.name} and need a few changes before it can go live:\n\n${reason}\n\nUpdate the venue from your dashboard and submit it again.`);
    res.json({ ok: true });
  }),
);

adminRouter.post(
  "/venues/:id/suspend",
  handler(async (req, res) => {
    const { reason } = reasonSchema.parse(req.body);
    const v = await venueWithOwner(String(req.params.id));
    if (v.status !== "APPROVED") throw badRequest("Only live venues can be suspended");
    await prisma.venue.update({ where: { id: v.id }, data: { status: "SUSPENDED", rejectionReason: reason } });
    await notify(v.owner.email, v.owner.name, `${v.name} has been suspended`, `${v.name} is hidden from players for now:\n\n${reason}\n\nExisting bookings are not cancelled automatically. Reply to this email or contact support to resolve this.`);
    res.json({ ok: true });
  }),
);

adminRouter.post(
  "/venues/:id/restore",
  handler(async (req, res) => {
    const v = await venueWithOwner(String(req.params.id));
    if (v.status !== "SUSPENDED") throw badRequest("Only suspended venues can be restored");
    await prisma.venue.update({ where: { id: v.id }, data: { status: "APPROVED", rejectionReason: null } });
    await notify(v.owner.email, v.owner.name, `${v.name} is live again`, `${v.name} is visible to players again.`);
    res.json({ ok: true });
  }),
);

// ---------- Coaches ----------

adminRouter.get(
  "/coaches",
  handler(async (req, res) => {
    const q = z.object({ status: z.enum(["pending", "approved"]).default("pending"), page: pageParam }).parse(req.query);
    const where: Prisma.TrainerWhereInput = { approved: q.status === "approved" };
    const [rows, total] = await Promise.all([
      prisma.trainer.findMany({ where, include: { user: { select: { name: true, email: true, phone: true } } }, orderBy: { createdAt: "asc" }, skip: (q.page - 1) * PAGE, take: PAGE }),
      prisma.trainer.count({ where }),
    ]);
    res.json({
      coaches: rows.map((t) => ({
        id: t.id,
        slug: t.slug,
        user: t.user,
        headline: t.headline,
        bio: t.bio,
        sports: t.sports,
        city: t.city,
        hourlyRatePaise: t.hourlyRatePaise,
        experienceYears: t.experienceYears,
        certifications: t.certifications,
        photoUrl: t.photoUrl,
        approved: t.approved,
        createdAt: t.createdAt.toISOString(),
      })),
      total,
      page: q.page,
      pages: pages(total),
    });
  }),
);

async function setCoachApproved(id: string, approve: boolean) {
  const t = await prisma.trainer.findUnique({ where: { id }, include: { user: true } });
  if (!t) throw notFound("Coach not found");
  await prisma.trainer.update({ where: { id: t.id }, data: { approved: approve } });
  if (approve && !t.approved) {
    await notify(t.user.email, t.user.name, "Your coach profile is live", `Your coach profile is now live on Catch Your Table. Players can find you and send requests.\n\n${env().APP_URL}/coaches/${t.slug}`);
  }
}

adminRouter.post(
  "/coaches/:id/approve",
  handler(async (req, res) => {
    await setCoachApproved(String(req.params.id), true);
    res.json({ ok: true });
  }),
);

adminRouter.post(
  "/coaches/:id/hide",
  handler(async (req, res) => {
    await setCoachApproved(String(req.params.id), false);
    res.json({ ok: true });
  }),
);

// ---------- Users ----------

adminRouter.get(
  "/users",
  handler(async (req, res) => {
    const q = z.object({ q: z.string().trim().max(80).optional(), role: z.enum(["PLAYER", "OWNER", "ADMIN"]).optional(), page: pageParam }).parse(req.query);
    const where: Prisma.UserWhereInput = {};
    if (q.role) where.role = q.role;
    if (q.q) where.OR = [{ name: { contains: q.q, mode: "insensitive" } }, { email: { contains: q.q, mode: "insensitive" } }, { phone: { contains: q.q } }];
    const [rows, total] = await Promise.all([
      prisma.user.findMany({ where, orderBy: { createdAt: "desc" }, skip: (q.page - 1) * PAGE, take: PAGE, include: { _count: { select: { bookings: true, venues: true } } } }),
      prisma.user.count({ where }),
    ]);
    res.json({
      users: rows.map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        phone: u.phone,
        role: u.role,
        disabled: u.disabled,
        bookings: u._count.bookings,
        venues: u._count.venues,
        createdAt: u.createdAt.toISOString(),
      })),
      total,
      page: q.page,
      pages: pages(total),
    });
  }),
);

adminRouter.patch(
  "/users/:id",
  handler(async (req, res) => {
    const input = z.object({ role: z.enum(["PLAYER", "OWNER", "ADMIN"]).optional(), disabled: z.boolean().optional() }).parse(req.body);
    const id = String(req.params.id);
    if (id === req.user!.id) throw badRequest("You can't change your own account here");
    const u = await prisma.user.findUnique({ where: { id }, include: { _count: { select: { venues: true } } } });
    if (!u) throw notFound("User not found");
    if (input.role === "PLAYER" && u._count.venues > 0) throw badRequest("This user owns venues. Move or remove the venues first.");
    await prisma.user.update({
      where: { id },
      // Disabling or changing role signs the user out everywhere.
      data: { ...input, ...(input.disabled !== undefined || input.role ? { tokenVersion: { increment: 1 } } : {}) },
    });
    res.json({ ok: true });
  }),
);

// ---------- Bookings ----------

adminRouter.get(
  "/bookings",
  handler(async (req, res) => {
    const q = z
      .object({
        q: z.string().trim().max(80).optional(),
        status: z.enum(["PENDING_PAYMENT", "CONFIRMED", "CANCELLED", "EXPIRED", "COMPLETED"]).optional(),
        page: pageParam,
      })
      .parse(req.query);
    const where: Prisma.BookingWhereInput = { source: "ONLINE" };
    if (q.status) where.status = q.status;
    if (q.q) where.OR = [{ code: { equals: q.q.toUpperCase() } }, { user: { email: { contains: q.q, mode: "insensitive" } } }, { venue: { name: { contains: q.q, mode: "insensitive" } } }];
    const [rows, total] = await Promise.all([
      prisma.booking.findMany({
        where,
        include: {
          user: { select: { name: true, email: true } },
          venue: { select: { name: true, slug: true } },
          slots: { orderBy: { startsAt: "asc" }, take: 1 },
          payments: { include: { refunds: true } },
        },
        orderBy: { createdAt: "desc" },
        skip: (q.page - 1) * PAGE,
        take: PAGE,
      }),
      prisma.booking.count({ where }),
    ]);
    res.json({
      bookings: rows.map((b) => ({
        id: b.id,
        code: b.code,
        status: b.status,
        totalPaise: b.totalPaise,
        platformFeePaise: b.platformFeePaise,
        createdAt: b.createdAt.toISOString(),
        startsAt: b.slots[0]?.startsAt.toISOString() ?? null,
        player: b.user,
        venue: b.venue,
        paidPaise: b.payments.filter((p) => ["CAPTURED", "REFUNDED", "PARTIALLY_REFUNDED"].includes(p.status)).reduce((s, p) => s + p.amountPaise, 0),
        refundedPaise: b.payments.flatMap((p) => p.refunds).filter((r) => r.status !== "FAILED").reduce((s, r) => s + r.amountPaise, 0),
        refundFailed: b.payments.some((p) => p.refunds.some((r) => r.status === "FAILED")),
        provider: b.payments[0]?.provider ?? null,
      })),
      total,
      page: q.page,
      pages: pages(total),
    });
  }),
);

// ---------- Settings ----------

adminRouter.put(
  "/settings",
  handler(async (req, res) => {
    const { commissionPct: pct } = z
      .object({ commissionPct: z.number({ message: "Enter a percentage" }).min(0, "Can't be negative").max(30, "At most 30%").multipleOf(0.5, "Use steps of 0.5%") })
      .parse(req.body);
    await prisma.platformSetting.upsert({ where: { key: "commissionPct" }, update: { value: pct }, create: { key: "commissionPct", value: pct } });
    res.json({ commissionPct: pct });
  }),
);

// ---------- Contact messages ----------

adminRouter.get(
  "/messages",
  handler(async (req, res) => {
    const q = z.object({ handled: z.enum(["0", "1"]).default("0"), page: pageParam }).parse(req.query);
    const where = { handled: q.handled === "1" };
    const [rows, total] = await Promise.all([
      prisma.contactMessage.findMany({ where, orderBy: { createdAt: "desc" }, skip: (q.page - 1) * PAGE, take: PAGE }),
      prisma.contactMessage.count({ where }),
    ]);
    res.json({ messages: rows.map((m) => ({ ...m, createdAt: m.createdAt.toISOString() })), total, page: q.page, pages: pages(total) });
  }),
);

adminRouter.patch(
  "/messages/:id",
  handler(async (req, res) => {
    const { handled } = z.object({ handled: z.boolean() }).parse(req.body);
    const m = await prisma.contactMessage.findUnique({ where: { id: String(req.params.id) } });
    if (!m) throw notFound("Message not found");
    await prisma.contactMessage.update({ where: { id: m.id }, data: { handled } });
    res.json({ ok: true });
  }),
);
