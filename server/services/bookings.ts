import { randomInt } from "node:crypto";
import { prisma } from "../db.js";
import { Prisma, type Booking, type BookingSlot } from "../generated/prisma/client.js";
import { HttpError, badRequest, conflict, notFound } from "../lib/errors.js";
import { BOOKING_WINDOW_DAYS } from "./availability.js";
import { platformFee, priceForSlot } from "./pricing.js";
import { addDays, localToUtc, todayIn, utcToLocal } from "./time.js";

export const HOLD_MINUTES = 10;
export const MAX_SLOTS = 8;
export const MAX_PENDING_HOLDS = 3;

const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export function bookingCode(): string {
  let s = "";
  for (let i = 0; i < 6; i++) s += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  return `CYT-${s}`;
}

export async function commissionPct(): Promise<number> {
  const row = await prisma.platformSetting.findUnique({ where: { key: "commissionPct" } });
  const n = Number(row?.value ?? 10);
  return Number.isFinite(n) && n >= 0 && n <= 50 ? n : 10;
}

/** Releases slots whose payment window ran out. Cheap; called before any slot write or read. */
export async function expireStaleHolds(now = new Date()): Promise<number> {
  const stale = await prisma.booking.findMany({
    where: { status: "PENDING_PAYMENT", holdExpiresAt: { lt: now } },
    select: { id: true },
    take: 500,
  });
  if (stale.length === 0) return 0;
  const ids = stale.map((b) => b.id);
  await prisma.$transaction([
    prisma.bookingSlot.updateMany({ where: { bookingId: { in: ids } }, data: { active: false } }),
    prisma.booking.updateMany({ where: { id: { in: ids }, status: "PENDING_PAYMENT" }, data: { status: "EXPIRED" } }),
  ]);
  return ids.length;
}

export function isOverlapError(err: unknown): boolean {
  const text = err instanceof Error ? `${err.message} ${JSON.stringify((err as { meta?: unknown }).meta ?? "")}` : String(err);
  return /BookingSlot_no_overlap|23P01|exclusion constraint/i.test(text);
}

const isDeadlock = (err: unknown) => err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2034";

/**
 * Runs a slot write with its courts locked, so people racing for a court queue up. Without the lock,
 * simultaneous inserts wait on each other's overlap check and Postgres kills them as a deadlock.
 */
async function withCourtsLocked<T>(courtIds: string[], fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  const ids = [...new Set(courtIds)];
  for (let attempt = 1; ; attempt++) {
    try {
      return await prisma.$transaction(
        async (tx) => {
          await tx.$queryRaw`SELECT id FROM "Court" WHERE id IN (${Prisma.join(ids)}) ORDER BY id FOR NO KEY UPDATE`;
          return fn(tx);
        },
        { maxWait: 8000, timeout: 10000 },
      );
    } catch (err) {
      if (!isDeadlock(err) || attempt === 4) throw err;
      await new Promise((r) => setTimeout(r, randomInt(20, 100) * attempt));
    }
  }
}

export interface SlotRequest {
  courtId: string;
  start: string; // ISO
}

interface ResolvedSlot {
  courtId: string;
  startsAt: Date;
  endsAt: Date;
  pricePaise: number;
}

/** Validates requested slots against the venue's courts, hours, grid and booking window, and prices them. */
export async function resolveSlots(venueId: string, requests: SlotRequest[], opts: { now?: Date; allowPast?: boolean; anyStatus?: boolean } = {}) {
  const now = opts.now ?? new Date();
  if (requests.length === 0) throw badRequest("Choose at least one slot");
  if (requests.length > MAX_SLOTS) throw badRequest(`You can book up to ${MAX_SLOTS} slots at a time`);
  const venue = await prisma.venue.findUnique({
    where: { id: venueId },
    include: { openingHours: true, courts: { where: { active: true }, include: { pricingRules: true } } },
  });
  if (!venue || (!opts.anyStatus && venue.status !== "APPROVED")) throw notFound("Venue not found");

  const today = todayIn(venue.timezone, now);
  const lastDay = addDays(today, BOOKING_WINDOW_DAYS);
  const seen = new Set<string>();
  const resolved: ResolvedSlot[] = [];

  for (const r of requests) {
    const court = venue.courts.find((c) => c.id === r.courtId);
    if (!court) throw badRequest("One of the selected courts isn't available");
    const startsAt = new Date(r.start);
    if (Number.isNaN(startsAt.getTime())) throw badRequest("Invalid slot time");
    const key = `${court.id}|${startsAt.toISOString()}`;
    if (seen.has(key)) throw badRequest("The same slot was selected twice");
    seen.add(key);

    const local = utcToLocal(startsAt, venue.timezone);
    const hours = venue.openingHours.find((h) => h.dayOfWeek === local.dayOfWeek);
    const endMinute = local.minutes + court.slotMinutes;
    if (!hours || local.minutes < hours.opensAt || endMinute > hours.closesAt || (local.minutes - hours.opensAt) % court.slotMinutes !== 0) {
      throw badRequest("One of the selected slots isn't a valid slot for this court");
    }
    // Recompute from the local grid so the stored instant is canonical.
    const canonical = localToUtc(local.date, local.minutes, venue.timezone);
    if (canonical.getTime() !== startsAt.getTime()) throw badRequest("Invalid slot time");
    if (!opts.allowPast && startsAt <= now) throw badRequest("One of the selected slots has already started");
    if (!opts.allowPast && local.date > lastDay) throw badRequest(`You can book up to ${BOOKING_WINDOW_DAYS} days ahead`);

    resolved.push({
      courtId: court.id,
      startsAt,
      endsAt: localToUtc(local.date, endMinute, venue.timezone),
      pricePaise: priceForSlot(court.basePricePaise, court.pricingRules, local.dayOfWeek, local.minutes),
    });
  }
  // Slots on the same court in one request must not overlap each other.
  for (let i = 0; i < resolved.length; i++)
    for (let j = i + 1; j < resolved.length; j++) {
      const a = resolved[i]!;
      const b = resolved[j]!;
      if (a.courtId === b.courtId && a.startsAt < b.endsAt && b.startsAt < a.endsAt) throw badRequest("Selected slots overlap");
    }
  resolved.sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
  return { venue, slots: resolved };
}

async function createWithUniqueCode<T>(fn: (code: string) => Promise<T>): Promise<T> {
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      return await fn(bookingCode());
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002" && String(err.meta?.target ?? "").includes("code")) continue;
      throw err;
    }
  }
  throw new HttpError(500, "INTERNAL", "Couldn't create a booking code. Please try again.");
}

/** Holds slots for a player while they pay. */
export async function createHold(userId: string, venueId: string, requests: SlotRequest[], now = new Date()) {
  await expireStaleHolds(now);
  const pending = await prisma.booking.count({ where: { userId, status: "PENDING_PAYMENT" } });
  if (pending >= MAX_PENDING_HOLDS) {
    throw badRequest("You have unfinished bookings waiting for payment. Complete or cancel them first.");
  }
  const { venue, slots } = await resolveSlots(venueId, requests, { now });
  const subtotal = slots.reduce((s, x) => s + x.pricePaise, 0);
  const fee = platformFee(subtotal, await commissionPct());
  try {
    return await createWithUniqueCode((code) =>
      withCourtsLocked(slots.map((s) => s.courtId), (tx) => tx.booking.create({
        data: {
          code,
          userId,
          venueId: venue.id,
          status: "PENDING_PAYMENT",
          source: "ONLINE",
          subtotalPaise: subtotal,
          platformFeePaise: fee,
          totalPaise: subtotal,
          holdExpiresAt: new Date(now.getTime() + HOLD_MINUTES * 60000),
          slots: { create: slots.map((s) => ({ courtId: s.courtId, startsAt: s.startsAt, endsAt: s.endsAt, pricePaise: s.pricePaise, active: true })) },
        },
        include: { slots: true },
      })),
    );
  } catch (err) {
    if (isOverlapError(err)) throw conflict("Sorry, one or more of those slots was just booked by someone else. Please pick again.");
    throw err;
  }
}

/** Owner-created walk-in booking or maintenance block: confirmed immediately, no payment. */
export async function createOwnerBooking(
  ownerUserId: string,
  venueId: string,
  requests: SlotRequest[],
  kind: "WALK_IN" | "BLOCK",
  note: string | null,
  now = new Date(),
) {
  await expireStaleHolds(now);
  const { venue, slots } = await resolveSlots(venueId, requests, { now, anyStatus: true });
  const subtotal = kind === "BLOCK" ? 0 : slots.reduce((s, x) => s + x.pricePaise, 0);
  try {
    return await createWithUniqueCode((code) =>
      withCourtsLocked(slots.map((s) => s.courtId), (tx) => tx.booking.create({
        data: {
          code,
          userId: ownerUserId,
          venueId: venue.id,
          status: "CONFIRMED",
          source: kind,
          subtotalPaise: subtotal,
          platformFeePaise: 0,
          totalPaise: subtotal,
          note,
          slots: { create: slots.map((s) => ({ courtId: s.courtId, startsAt: s.startsAt, endsAt: s.endsAt, pricePaise: kind === "BLOCK" ? 0 : s.pricePaise, active: true })) },
        },
        include: { slots: true },
      })),
    );
  } catch (err) {
    if (isOverlapError(err)) throw conflict("One or more of those slots is already booked.");
    throw err;
  }
}

export type ConfirmResult = { outcome: "confirmed" | "already_confirmed" } | { outcome: "slots_lost" };

/**
 * Marks a booking paid. Idempotent. If the hold had expired and someone else took a slot
 * in the meantime, returns slots_lost so the caller refunds the payment.
 */
export async function confirmBooking(bookingId: string): Promise<ConfirmResult> {
  const booking = await prisma.booking.findUnique({ where: { id: bookingId }, include: { slots: { select: { courtId: true } } } });
  if (!booking) throw notFound("Booking not found");
  if (booking.status === "CONFIRMED" || booking.status === "COMPLETED") return { outcome: "already_confirmed" };
  if (booking.status === "CANCELLED") return { outcome: "slots_lost" };
  try {
    await withCourtsLocked(booking.slots.map((s) => s.courtId), async (tx) => {
      if (booking.status === "EXPIRED") {
        await tx.bookingSlot.updateMany({ where: { bookingId }, data: { active: true } });
      }
      const res = await tx.booking.updateMany({
        where: { id: bookingId, status: { in: ["PENDING_PAYMENT", "EXPIRED"] } },
        data: { status: "CONFIRMED", holdExpiresAt: null },
      });
      if (res.count === 0) throw new Error("STATE_CHANGED");
    });
    return { outcome: "confirmed" };
  } catch (err) {
    if (isOverlapError(err)) return { outcome: "slots_lost" };
    if (err instanceof Error && err.message === "STATE_CHANGED") {
      const fresh = await prisma.booking.findUniqueOrThrow({ where: { id: bookingId } });
      return fresh.status === "CONFIRMED" ? { outcome: "already_confirmed" } : { outcome: "slots_lost" };
    }
    throw err;
  }
}

export function firstSlotStart(slots: Pick<BookingSlot, "startsAt">[]): Date {
  return new Date(Math.min(...slots.map((s) => s.startsAt.getTime())));
}
export function lastSlotEnd(slots: Pick<BookingSlot, "endsAt">[]): Date {
  return new Date(Math.max(...slots.map((s) => s.endsAt.getTime())));
}

/** Refund percentage a player gets for cancelling now, under the venue's policy. */
export function refundPctForPlayerCancel(
  venue: { freeCancellationHours: number; lateCancelRefundPct: number },
  startsAt: Date,
  now = new Date(),
): number | null {
  if (startsAt <= now) return null; // too late to cancel
  const hoursBefore = (startsAt.getTime() - now.getTime()) / 3600000;
  return hoursBefore >= venue.freeCancellationHours ? 100 : venue.lateCancelRefundPct;
}

/** Display status: confirmed bookings whose last slot ended are shown as completed. */
export function displayStatus(b: Pick<Booking, "status">, slots: Pick<BookingSlot, "endsAt">[], now = new Date()) {
  if (b.status === "CONFIRMED" && slots.length && lastSlotEnd(slots) <= now) return "COMPLETED" as const;
  return b.status;
}
