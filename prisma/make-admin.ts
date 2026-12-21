// Promote an existing account to admin: npm run make-admin -- you@example.com
import "dotenv/config";

// This script only needs the database; the session secret isn't used here.
process.env.JWT_SECRET ??= "make-admin-script-does-not-sign-sessions-000000";
const { prisma } = await import("../server/db.js");

const email = process.argv[2]?.trim().toLowerCase();
if (!email) {
  console.error("Usage: npm run make-admin -- you@example.com");
  process.exit(1);
}
const user = await prisma.user.findUnique({ where: { email } });
if (!user) {
  console.error(`No account found for ${email}. Sign up on the site first.`);
  process.exit(1);
}
await prisma.user.update({ where: { id: user.id }, data: { role: "ADMIN", tokenVersion: { increment: 1 } } });
console.info(`${email} is now an admin. Sign in again to open /admin.`);
await prisma.$disconnect();
