import { prisma } from "../db.js";
import { priceForSlot } from "./pricing.js";
import { dayOfWeek, localToUtc } from "./time.js";

export type SlotStatus = "available" | "booked" | "past" | "blocked";

export interface SlotView {
  start: string; // ISO UTC
  end: string;
  startMinute: number;
  endMinute: number;
  pricePaise: number;
  status: SlotStatus;
}

export interface CourtAvailability {
  courtId: string;
  name: string;
  sport: { slug: string; name: string };
  slotMinutes: number;
  slots: SlotView[];
}

/** How far ahead players can book. */
export const BOOKING_WINDOW_DAYS = 30;
/** Slots starting sooner than this can't be booked online. */
export const MIN_LEAD_MINUTES = 0;

type CourtWithRules = {
  id: string;
  name: string;
  slotMinutes: number;
  basePricePaise: number;
  sport: { slug: string; name: string };
  pricingRules: { dayOfWeek: number | null; startMinute: number; endMinute: number; pricePaise: number }[];
};

/** Builds the slot grid for every court of a venue on one local date. */
export async function venueAvailability(
  venue: { id: string; timezone: string },
  date: string,
  opts: { courtIds?: string[]; sportSlug?: string; now?: Date } = {},
): Promise<CourtAvailability[]> {
  const now = opts.now ?? new Date();
  const dow = dayOfWeek(date);
  const [hours, courts] = await Promise.all([
    prisma.openingHours.findUnique({ where: { venueId_dayOfWeek: { venueId: venue.id, dayOfWeek: dow } } }),
    prisma.court.findMany({
      where: {
        venueId: venue.id,
        active: true,
        ...(opts.courtIds ? { id: { in: opts.courtIds } } : {}),
        ...(opts.sportSlug ? { sport: { slug: opts.sportSlug } } : {}),
      },
      include: { sport: { select: { slug: true, name: true } }, pricingRules: true },
      orderBy: [{ sport: { name: "asc" } }, { name: "asc" }],
    }),
  ]);
  if (!hours || courts.length === 0) {
    return courts.map((c) => ({ courtId: c.id, name: c.name, sport: c.sport, slotMinutes: c.slotMinutes, slots: [] }));
  }

  const dayStart = localToUtc(date, hours.opensAt, venue.timezone);
  const dayEnd = localToUtc(date, hours.closesAt, venue.timezone);
  const taken = await prisma.bookingSlot.findMany({
    where: { courtId: { in: courts.map((c) => c.id) }, active: true, startsAt: { lt: dayEnd }, endsAt: { gt: dayStart } },
    select: { courtId: true, startsAt: true, endsAt: true, booking: { select: { source: true } } },
  });

  return courts.map((court: CourtWithRules) => {
    const mine = taken.filter((t) => t.courtId === court.id);
    const slots: SlotView[] = [];
    for (let m = hours.opensAt; m + court.slotMinutes <= hours.closesAt; m += court.slotMinutes) {
      const start = localToUtc(date, m, venue.timezone);
      const end = localToUtc(date, m + court.slotMinutes, venue.timezone);
      const clash = mine.find((t) => t.startsAt < end && t.endsAt > start);
      let status: SlotStatus = "available";
      if (start.getTime() < now.getTime() + MIN_LEAD_MINUTES * 60000) status = "past";
      else if (clash) status = clash.booking.source === "BLOCK" ? "blocked" : "booked";
      slots.push({
        start: start.toISOString(),
        end: end.toISOString(),
        startMinute: m,
        endMinute: m + court.slotMinutes,
        pricePaise: priceForSlot(court.basePricePaise, court.pricingRules, dow, m),
        status,
      });
    }
    return { courtId: court.id, name: court.name, sport: court.sport, slotMinutes: court.slotMinutes, slots };
  });
}
