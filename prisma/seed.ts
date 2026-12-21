// Seeds reference data. Safe to run repeatedly (upserts).
// Demo venues/users are added only when SEED_DEMO=1 (never in production by default).
import "dotenv/config";
import { prisma } from "../server/db.js";

export const SPORTS = [
  { slug: "badminton", name: "Badminton" },
  { slug: "football", name: "Football" },
  { slug: "cricket", name: "Cricket" },
  { slug: "tennis", name: "Tennis" },
  { slug: "table-tennis", name: "Table Tennis" },
  { slug: "basketball", name: "Basketball" },
  { slug: "pickleball", name: "Pickleball" },
  { slug: "swimming", name: "Swimming" },
];

export async function seedReference() {
  for (const s of SPORTS) {
    await prisma.sport.upsert({ where: { slug: s.slug }, update: { name: s.name }, create: s });
  }
  await prisma.platformSetting.upsert({
    where: { key: "commissionPct" },
    update: {},
    create: { key: "commissionPct", value: 10 },
  });
}

async function main() {
  await seedReference();
  if (process.env.SEED_DEMO === "1") {
    const { seedDemo } = await import("./demo.js");
    await seedDemo();
  }
  console.info("Seed complete");
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main()
    .catch((e) => {
      console.error(e);
      process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
}
