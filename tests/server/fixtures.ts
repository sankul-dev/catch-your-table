import { prisma } from "../../server/db.js";
import { localToUtc, todayIn, addDays } from "../../server/services/time.js";

/** Creates an approved venue open 06:00–22:00 daily with one badminton court (₹500, ₹700 from 18:00). */
export async function makeVenue(ownerId: string, overrides: { status?: "APPROVED" | "DRAFT"; freeCancellationHours?: number; lateCancelRefundPct?: number } = {}) {
  const sport = await prisma.sport.findUniqueOrThrow({ where: { slug: "badminton" } });
  const football = await prisma.sport.findUniqueOrThrow({ where: { slug: "football" } });
  const venue = await prisma.venue.create({
    data: {
      ownerId,
      name: "Test Arena",
      slug: `test-arena-${Math.random().toString(36).slice(2, 8)}`,
      addressLine: "1 Test Road",
      city: "Pune",
      state: "Maharashtra",
      pincode: "411001",
      latitude: 18.5,
      longitude: 73.8,
      description: "A test venue with enough description text to pass checks.",
      status: overrides.status ?? "APPROVED",
      freeCancellationHours: overrides.freeCancellationHours ?? 24,
      lateCancelRefundPct: overrides.lateCancelRefundPct ?? 0,
      openingHours: { create: [0, 1, 2, 3, 4, 5, 6].map((d) => ({ dayOfWeek: d, opensAt: 360, closesAt: 1320 })) },
      courts: {
        create: [
          { name: "Court 1", sportId: sport.id, slotMinutes: 60, basePricePaise: 50000, pricingRules: { create: [{ dayOfWeek: null, startMinute: 1080, endMinute: 1320, pricePaise: 70000 }] } },
          { name: "Turf", sportId: football.id, slotMinutes: 60, basePricePaise: 150000 },
        ],
      },
      photos: { create: [{ url: "/images/venues/badminton-1.jpg", alt: "Court" }] },
    },
    include: { courts: true },
  });
  return { venue, court: venue.courts.find((c) => c.name === "Court 1")!, turf: venue.courts.find((c) => c.name === "Turf")! };
}

/** ISO start time for a slot `daysAhead` days from today at local `hour`. */
export function slotAt(daysAhead: number, hour: number): string {
  const date = addDays(todayIn("Asia/Kolkata"), daysAhead);
  return localToUtc(date, hour * 60, "Asia/Kolkata").toISOString();
}

export function dateAhead(daysAhead: number) {
  return addDays(todayIn("Asia/Kolkata"), daysAhead);
}
