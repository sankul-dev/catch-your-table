import type { Prisma } from "../generated/prisma/client.js";

export const venueCardInclude = {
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
  };
}
export type VenueCard = ReturnType<typeof toVenueCard>;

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
