// Demo data for local development and preview deployments.
// Venue names are fictional; photos are Pexels-licensed (see CREDITS.md).
import bcrypt from "bcryptjs";
import { prisma } from "../server/db.js";

type CourtSeed = { name: string; sport: string; slotMinutes: number; base: number; peak?: number; weekend?: number };
type VenueSeed = {
  slug: string;
  name: string;
  city: string;
  state: string;
  pincode: string;
  addressLine: string;
  lat: number;
  lng: number;
  description: string;
  amenities: string[];
  rules: string;
  opens: number;
  closes: number;
  photos: string[];
  courts: CourtSeed[];
  freeCancellationHours?: number;
  lateCancelRefundPct?: number;
};

const H = (h: number, m = 0) => h * 60 + m;

export const DEMO_VENUES: VenueSeed[] = [
  {
    slug: "smash-point-badminton-arena-baner",
    name: "Smash Point Badminton Arena",
    city: "Pune",
    state: "Maharashtra",
    pincode: "411045",
    addressLine: "Plot 14, Baner–Pashan Link Road, Baner",
    lat: 18.559,
    lng: 73.7868,
    description:
      "Six air-conditioned wooden courts with professional mats and anti-glare lighting. Popular with evening leagues, so book peak slots early. Rackets and shuttles available at the front desk.",
    amenities: ["Parking", "Changing rooms", "Drinking water", "Washrooms", "Air conditioned", "Equipment on rent", "Seating area"],
    rules: "Non-marking shoes only. Please arrive 10 minutes before your slot. Food is not allowed on court.",
    opens: H(6),
    closes: H(23),
    photos: ["badminton-1", "badminton-3", "badminton-2"],
    courts: [1, 2, 3, 4, 5, 6].map((n) => ({ name: `Court ${n}`, sport: "badminton", slotMinutes: 60, base: 400, peak: 550, weekend: 600 })),
  },
  {
    slug: "kickoff-turf-kothrud",
    name: "Kickoff Turf",
    city: "Pune",
    state: "Maharashtra",
    pincode: "411038",
    addressLine: "Behind City Pride, Paud Road, Kothrud",
    lat: 18.5074,
    lng: 73.8077,
    description: "FIFA-grade artificial grass with floodlights for 5-a-side and 7-a-side football. The turf converts to box cricket on request. Bibs and a ball included with every booking.",
    amenities: ["Parking", "Floodlights", "Drinking water", "Washrooms", "Changing rooms", "First aid"],
    rules: "Studs are not allowed; use turf shoes. Maximum 14 players per booking.",
    opens: H(5),
    closes: H(24),
    photos: ["football-1", "football-3", "football-2"],
    courts: [
      { name: "5-a-side Pitch A", sport: "football", slotMinutes: 60, base: 1200, peak: 1600, weekend: 1800 },
      { name: "7-a-side Pitch", sport: "football", slotMinutes: 60, base: 1800, peak: 2400, weekend: 2600 },
      { name: "Box Cricket", sport: "cricket", slotMinutes: 60, base: 1000, peak: 1400, weekend: 1500 },
    ],
    freeCancellationHours: 12,
  },
  {
    slug: "boundary-line-cricket-nets-wakad",
    name: "Boundary Line Cricket Nets",
    city: "Pune",
    state: "Maharashtra",
    pincode: "411057",
    addressLine: "Survey No. 112, Bhumkar Chowk Road, Wakad",
    lat: 18.5975,
    lng: 73.7615,
    description: "Four practice nets with turf and matting wickets, plus a bowling machine lane. Coaches are available on weekends for batting and bowling sessions.",
    amenities: ["Parking", "Floodlights", "Drinking water", "Washrooms", "Coaching available", "Equipment on rent"],
    rules: "Helmets are compulsory when facing the bowling machine. Bring your own kit or rent one at the counter.",
    opens: H(6),
    closes: H(22),
    photos: ["cricket-3", "cricket-1", "cricket-2"],
    courts: [
      { name: "Turf Net 1", sport: "cricket", slotMinutes: 60, base: 600, peak: 800 },
      { name: "Turf Net 2", sport: "cricket", slotMinutes: 60, base: 600, peak: 800 },
      { name: "Matting Net", sport: "cricket", slotMinutes: 60, base: 450, peak: 600 },
      { name: "Bowling Machine Lane", sport: "cricket", slotMinutes: 30, base: 500, peak: 650 },
    ],
  },
  {
    slug: "deccan-racquet-club-koregaon-park",
    name: "Deccan Racquet Club",
    city: "Pune",
    state: "Maharashtra",
    pincode: "411001",
    addressLine: "Lane 6, North Main Road, Koregaon Park",
    lat: 18.5362,
    lng: 73.894,
    description: "Three hard tennis courts and two dedicated pickleball courts in a leafy setting. Ball machine and coaching available. Great for early morning games before the heat.",
    amenities: ["Parking", "Floodlights", "Changing rooms", "Showers", "Cafeteria", "Coaching available", "Lockers"],
    rules: "Proper tennis shoes required. Slots include a 5-minute changeover.",
    opens: H(5, 30),
    closes: H(22),
    photos: ["tennis-3", "tennis-1", "pickleball-1", "tennis-4"],
    courts: [
      { name: "Tennis Court 1", sport: "tennis", slotMinutes: 60, base: 700, peak: 900, weekend: 1000 },
      { name: "Tennis Court 2", sport: "tennis", slotMinutes: 60, base: 700, peak: 900, weekend: 1000 },
      { name: "Tennis Court 3", sport: "tennis", slotMinutes: 60, base: 650, peak: 850 },
      { name: "Pickleball Court A", sport: "pickleball", slotMinutes: 60, base: 500, peak: 650, weekend: 700 },
      { name: "Pickleball Court B", sport: "pickleball", slotMinutes: 60, base: 500, peak: 650, weekend: 700 },
    ],
    freeCancellationHours: 24,
    lateCancelRefundPct: 50,
  },
  {
    slug: "hoopstreet-courts-aundh",
    name: "Hoopstreet Courts",
    city: "Pune",
    state: "Maharashtra",
    pincode: "411007",
    addressLine: "ITI Road, near Parihar Chowk, Aundh",
    lat: 18.5603,
    lng: 73.8077,
    description: "Two full-size outdoor basketball courts with acrylic surface and glass backboards. Half-court bookings available for smaller groups.",
    amenities: ["Floodlights", "Drinking water", "Washrooms", "Seating area"],
    rules: "No hanging on the rims. Bookings are for a full court unless marked half court.",
    opens: H(6),
    closes: H(22),
    photos: ["basketball-1", "basketball-3", "basketball-2"],
    courts: [
      { name: "Full Court 1", sport: "basketball", slotMinutes: 60, base: 900, peak: 1200 },
      { name: "Full Court 2", sport: "basketball", slotMinutes: 60, base: 900, peak: 1200 },
      { name: "Half Court", sport: "basketball", slotMinutes: 60, base: 500, peak: 650 },
    ],
  },
  {
    slug: "bluewave-aquatic-centre-viman-nagar",
    name: "Bluewave Aquatic Centre",
    city: "Pune",
    state: "Maharashtra",
    pincode: "411014",
    addressLine: "Datta Mandir Chowk, Viman Nagar",
    lat: 18.5679,
    lng: 73.9143,
    description: "25-metre heated indoor pool with six lanes. Book a private lane for training or a lap swim session. Certified lifeguards on duty at all times.",
    amenities: ["Parking", "Changing rooms", "Showers", "Lockers", "First aid", "Washrooms"],
    rules: "Swim caps are compulsory. Shower before entering the pool. Children under 12 must be accompanied by an adult.",
    opens: H(6),
    closes: H(21),
    photos: ["swimming-1", "swimming-3", "swimming-2"],
    courts: [1, 2, 3, 4].map((n) => ({ name: `Lane ${n}`, sport: "swimming", slotMinutes: 45, base: 250, peak: 300, weekend: 350 })),
  },
  {
    slug: "spin-studio-table-tennis-hadapsar",
    name: "Spin Studio",
    city: "Pune",
    state: "Maharashtra",
    pincode: "411028",
    addressLine: "2nd Floor, Amanora Link Road, Hadapsar",
    lat: 18.5089,
    lng: 73.926,
    description: "Eight competition tables with sprung flooring and proper lighting, in an air-conditioned hall. Robot trainer available on Table 8.",
    amenities: ["Air conditioned", "Drinking water", "Washrooms", "Equipment on rent", "Wi-Fi"],
    rules: "Indoor shoes only. Paddles and balls available to rent.",
    opens: H(7),
    closes: H(23),
    photos: ["table-tennis-1", "table-tennis-2"],
    courts: [1, 2, 3, 4, 5, 6, 7, 8].map((n) => ({ name: `Table ${n}`, sport: "table-tennis", slotMinutes: 60, base: 200, peak: 300 })),
  },
  {
    slug: "all-sports-hub-hinjewadi",
    name: "All Sports Hub",
    city: "Pune",
    state: "Maharashtra",
    pincode: "411057",
    addressLine: "Phase 1, Rajiv Gandhi Infotech Park, Hinjewadi",
    lat: 18.5913,
    lng: 73.7389,
    description: "A multi-sport complex close to the IT park: badminton, football turf, pickleball and table tennis under one roof. Corporate team bookings welcome.",
    amenities: ["Parking", "Floodlights", "Changing rooms", "Showers", "Cafeteria", "Drinking water", "Washrooms", "Wi-Fi"],
    rules: "Non-marking shoes for indoor courts; turf shoes for the football pitch.",
    opens: H(6),
    closes: H(23),
    photos: ["pickleball-2", "badminton-2", "football-2"],
    courts: [
      { name: "Badminton 1", sport: "badminton", slotMinutes: 60, base: 450, peak: 600 },
      { name: "Badminton 2", sport: "badminton", slotMinutes: 60, base: 450, peak: 600 },
      { name: "Turf", sport: "football", slotMinutes: 60, base: 1400, peak: 1900, weekend: 2000 },
      { name: "Pickleball", sport: "pickleball", slotMinutes: 60, base: 550, peak: 700 },
      { name: "TT Table", sport: "table-tennis", slotMinutes: 60, base: 250, peak: 350 },
    ],
  },
  {
    slug: "seaside-turf-andheri-mumbai",
    name: "Seaside Turf",
    city: "Mumbai",
    state: "Maharashtra",
    pincode: "400053",
    addressLine: "Off Link Road, Lokhandwala, Andheri West",
    lat: 19.1364,
    lng: 72.8296,
    description: "Rooftop football turf with sea breeze and floodlights, open late every night.",
    amenities: ["Floodlights", "Drinking water", "Washrooms", "Changing rooms"],
    rules: "Turf shoes only. Maximum 12 players.",
    opens: H(6),
    closes: H(24),
    photos: ["football-3", "football-1"],
    courts: [{ name: "Rooftop Turf", sport: "football", slotMinutes: 60, base: 1800, peak: 2500, weekend: 2800 }],
  },
  {
    slug: "koramangala-shuttle-house-bengaluru",
    name: "Koramangala Shuttle House",
    city: "Bengaluru",
    state: "Karnataka",
    pincode: "560034",
    addressLine: "5th Block, 80 Feet Road, Koramangala",
    lat: 12.9352,
    lng: 77.6245,
    description: "Four synthetic badminton courts with excellent ventilation, a short walk from Forum.",
    amenities: ["Changing rooms", "Drinking water", "Washrooms", "Equipment on rent"],
    rules: "Non-marking shoes only.",
    opens: H(5, 30),
    closes: H(23),
    photos: ["badminton-3", "badminton-1"],
    courts: [1, 2, 3, 4].map((n) => ({ name: `Court ${n}`, sport: "badminton", slotMinutes: 60, base: 450, peak: 650, weekend: 700 })),
  },
];

export async function seedDemo() {
  const isProd = process.env.NODE_ENV === "production";
  const demoPassword = process.env.DEMO_PASSWORD ?? (isProd ? undefined : "Demo@1234");
  if (!demoPassword) {
    console.warn("SEED_DEMO in production needs DEMO_PASSWORD; skipping demo accounts and venues.");
    return;
  }
  // Demo passwords are re-synced on every deploy, so changing DEMO_PASSWORD in the host's settings takes effect on the next build.
  const hash = await bcrypt.hash(demoPassword.trim(), 12);
  const owner = await prisma.user.upsert({
    where: { email: "owner@demo.catchyourtable.in" },
    update: { passwordHash: hash },
    create: { email: "owner@demo.catchyourtable.in", name: "Demo Venue Owner", role: "OWNER", passwordHash: hash, emailVerified: true },
  });
  const player = await prisma.user.upsert({
    where: { email: "player@demo.catchyourtable.in" },
    update: { passwordHash: hash },
    create: { email: "player@demo.catchyourtable.in", name: "Demo Player", role: "PLAYER", passwordHash: hash, emailVerified: true, phone: "+919876543210" },
  });
  const adminPassword = process.env.DEMO_ADMIN_PASSWORD ?? (isProd ? undefined : demoPassword);
  if (adminPassword) {
    const adminHash = await bcrypt.hash(adminPassword.trim(), 12);
    await prisma.user.upsert({
      where: { email: "admin@demo.catchyourtable.in" },
      update: { passwordHash: adminHash },
      create: { email: "admin@demo.catchyourtable.in", name: "Platform Admin", role: "ADMIN", passwordHash: adminHash, emailVerified: true },
    });
  }

  const sports = new Map((await prisma.sport.findMany()).map((s) => [s.slug, s.id]));
  for (const v of DEMO_VENUES) {
    if (await prisma.venue.findUnique({ where: { slug: v.slug } })) continue;
    await prisma.venue.create({
      data: {
        slug: v.slug,
        name: v.name,
        ownerId: owner.id,
        city: v.city,
        state: v.state,
        pincode: v.pincode,
        addressLine: v.addressLine,
        latitude: v.lat,
        longitude: v.lng,
        description: v.description,
        amenities: v.amenities,
        rules: v.rules,
        status: "APPROVED",
        phone: "+919800000000",
        freeCancellationHours: v.freeCancellationHours ?? 24,
        lateCancelRefundPct: v.lateCancelRefundPct ?? 0,
        openingHours: { create: [0, 1, 2, 3, 4, 5, 6].map((d) => ({ dayOfWeek: d, opensAt: v.opens, closesAt: v.closes })) },
        photos: { create: v.photos.map((p, i) => ({ url: `/images/venues/${p}.jpg`, alt: `${v.name}`, credit: "Pexels", sortOrder: i })) },
        courts: {
          create: v.courts.map((c) => ({
            name: c.name,
            sportId: sports.get(c.sport)!,
            slotMinutes: c.slotMinutes,
            basePricePaise: c.base * 100,
            pricingRules: {
              create: [
                ...(c.peak ? [{ dayOfWeek: null, startMinute: H(17), endMinute: H(22), pricePaise: c.peak * 100 }] : []),
                ...(c.weekend ? [0, 6].map((d) => ({ dayOfWeek: d, startMinute: 0, endMinute: 1440, pricePaise: c.weekend! * 100 })) : []),
              ],
            },
          })),
        },
      },
    });
  }
  await seedDemoGames(player.id, sports);
  await seedDemoCoaches();
  console.info(`Demo data ready: ${DEMO_VENUES.length} venues. Demo accounts use the password from DEMO_PASSWORD.`);
}

const IST_OFFSET_MS = 330 * 60000;

/** A few upcoming pickup games hosted by the demo player, so the games page isn't empty in a demo. */
async function seedDemoGames(hostId: string, sports: Map<string, string>) {
  const upcoming = await prisma.event.count({ where: { hostId, startsAt: { gt: new Date() }, status: { in: ["OPEN", "FULL"] } } });
  if (upcoming > 0) return;
  const games = [
    { venue: "smash-point-badminton-arena-baner", sport: "badminton", title: "Evening doubles, intermediate", days: 2, hour: 19, minutes: 90, max: 4, skill: "INTERMEDIATE" as const, fee: 200 },
    { venue: "kickoff-turf-kothrud", sport: "football", title: "Sunday morning 5-a-side", days: 4, hour: 7, minutes: 60, max: 10, skill: "ANY" as const, fee: 150 },
    { venue: "deccan-racquet-club-koregaon-park", sport: "tennis", title: "Beginner-friendly tennis rally", days: 6, hour: 18, minutes: 60, max: 4, skill: "BEGINNER" as const, fee: 0 },
  ];
  for (const g of games) {
    const venue = await prisma.venue.findUnique({ where: { slug: g.venue } });
    const sportId = sports.get(g.sport);
    if (!venue || !sportId) continue;
    // Midnight today in India, then the chosen day and hour.
    const now = new Date();
    const istMidnight = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) - IST_OFFSET_MS + (now.getUTCHours() * 60 + now.getUTCMinutes() >= 1440 - 330 ? 86400000 : 0);
    const startsAt = new Date(istMidnight + g.days * 86400000 + g.hour * 3600000);
    await prisma.event.create({
      data: {
        hostId,
        sportId,
        venueId: venue.id,
        title: g.title,
        description: "Demo game. Join to see how games work.",
        addressText: `${venue.name}, ${venue.addressLine}`,
        city: venue.city,
        latitude: venue.latitude,
        longitude: venue.longitude,
        startsAt,
        endsAt: new Date(startsAt.getTime() + g.minutes * 60000),
        maxPlayers: g.max,
        skillLevel: g.skill,
        feePaise: g.fee * 100,
        participants: { create: [{ userId: hostId }] },
      },
    });
  }
}

/** Sample coach profiles so the coaches page isn't empty in a demo. Their accounts have no password, so nobody can sign in as them. */
const DEMO_COACHES = [
  {
    slug: "aarav-kulkarni-badminton",
    name: "Aarav Kulkarni",
    headline: "Badminton coach for beginners and club players",
    bio: "Former state-level doubles player. I focus on footwork, grip and simple drills you can practise on your own. Group and one-on-one sessions in Baner and Aundh.",
    sports: ["badminton"],
    rate: 800,
    years: 9,
    certifications: ["Level 1 badminton coaching certificate"],
  },
  {
    slug: "meera-iyer-tennis",
    name: "Meera Iyer",
    headline: "Tennis coaching for kids and adults",
    bio: "I help new players build a reliable forehand, backhand and serve, and help returning players get match-ready. Weekend batches at Koregaon Park.",
    sports: ["tennis", "pickleball"],
    rate: 1200,
    years: 12,
    certifications: ["Certified tennis coach"],
  },
  {
    slug: "rohan-deshmukh-football",
    name: "Rohan Deshmukh",
    headline: "Football fitness and skills sessions",
    bio: "Small-group sessions on first touch, passing and match fitness. Good for school teams and weekend 5-a-side players. Turf sessions in Kothrud.",
    sports: ["football"],
    rate: 600,
    years: 6,
    certifications: ["Grassroots football coaching certificate"],
  },
  {
    slug: "sana-shaikh-swimming",
    name: "Sana Shaikh",
    headline: "Learn to swim, at any age",
    bio: "Patient, step-by-step lessons for complete beginners, plus stroke correction for regular swimmers. Morning and evening slots at Viman Nagar.",
    sports: ["swimming"],
    rate: 900,
    years: 8,
    certifications: ["Certified swimming instructor", "First aid and CPR"],
  },
];

async function seedDemoCoaches() {
  for (const c of DEMO_COACHES) {
    if (await prisma.trainer.findUnique({ where: { slug: c.slug } })) continue;
    const email = `${c.slug.split("-").slice(0, 2).join(".")}@demo.catchyourtable.in`;
    const user = await prisma.user.upsert({
      where: { email },
      update: {},
      create: { email, name: c.name, role: "PLAYER", emailVerified: true },
    });
    await prisma.trainer.create({
      data: {
        userId: user.id,
        slug: c.slug,
        headline: c.headline,
        bio: c.bio,
        sports: c.sports,
        city: "Pune",
        hourlyRatePaise: c.rate * 100,
        experienceYears: c.years,
        certifications: c.certifications,
        approved: true,
      },
    });
  }
}
