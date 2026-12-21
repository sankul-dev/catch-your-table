import { afterAll, beforeEach } from "vitest";
import { applyTestEnv } from "./env.js";

applyTestEnv();

const { prisma } = await import("../../server/db.js");
const { seedReference } = await import("../../prisma/seed.js");
const { outbox } = await import("../../server/lib/mailer.js");

beforeEach(async () => {
  const tables = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  if (tables.length) {
    await prisma.$executeRawUnsafe(`TRUNCATE ${tables.map((t) => `"${t.tablename}"`).join(", ")} RESTART IDENTITY CASCADE`);
  }
  await seedReference();
  outbox.length = 0;
});

afterAll(async () => {
  await prisma.$disconnect();
});
