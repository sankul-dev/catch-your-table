import type { Prisma } from "../generated/prisma/client.js";
import { BOOKING_WINDOW_DAYS } from "./availability.js";
import { todayIn } from "./time.js";

/** The demo seed (prisma/demo.ts) puts its made-up venues under this account. */
export const isSampleOwner = (email: string) => email === "owner@demo.catchyourtable.in";

export const venueCardInclude = {
  owner: { select: { email: true } },
  photos: { orderBy: { sortOrder: "asc" }, take: 1 },
  courts: { where: { active: true }, select: { basePricePaise: true, sport: { select: { slug: true, name: true } }, pricingRules: { select: { pricePaise: true } } } },
} satisfies Prisma.VenueInclude;

type CardVenue = Prisma.VenueGetPayload<{ include: typeof venueCardInclude }>;

export function minPrice(v: Pick<CardVenue, "courts">): number | null {
  const prices = v.courts.flatMap((c) => [c.basePricePaise, ...c.pricingRules.map((r) => r.pricePaise)]);
  return prices.length ? Math.min(...prices) : null;
}

export function sportsOf(v: Pick<CardVenue, "courts">) {
  const map = new Map<string, string>();
  for (const c of v.courts) map.set(c.sport.slug, c.sport.name);
  return [...map].map(([slug, name]) => ({ slug, name })).sort((a, b) => a.name.localeCompare(b.name));
}

export function toVenueCard(v: CardVenue) {
  return {
    id: v.id,
    slug: v.slug,
    name: v.name,
    city: v.city,
    addressLine: v.addressLine,
    latitude: v.latitude,
    longitude: v.longitude,
    ratingAvg: Math.round(v.ratingAvg * 10) / 10,
    ratingCount: v.ratingCount,
    amenities: v.amenities,
    sports: sportsOf(v),
    minPricePaise: minPrice(v),
    photo: v.photos[0] ? { url: v.photos[0].url, alt: v.photos[0].alt } : null,
    status: v.status,
    isSample: isSampleOwner(v.owner.email),
  };
}
export type VenueCard = ReturnType<typeof toVenueCard>;

export const venueDetailInclude = {
  photos: { orderBy: { sortOrder: "asc" } },
  openingHours: { orderBy: { dayOfWeek: "asc" } },
  courts: {
    where: { active: true },
    include: { sport: { select: { slug: true, name: true } }, pricingRules: true },
    orderBy: [{ sport: { name: "asc" } }, { name: "asc" }],
  },
  owner: { select: { name: true, email: true } },
} satisfies Prisma.VenueInclude;

export function toVenueDetail(v: Prisma.VenueGetPayload<{ include: typeof venueDetailInclude }>) {
  return {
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
    isSample: isSampleOwner(v.owner.email),
    hostName: v.owner.name,
    bookingWindowDays: BOOKING_WINDOW_DAYS,
    today: todayIn(v.timezone),
  };
}

export function slugify(s: string): string {
  return (
    s
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "venue"
  );
}
