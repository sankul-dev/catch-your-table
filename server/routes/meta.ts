import { Router } from "express";
import { prisma } from "../db.js";
import { env } from "../env.js";
import { handler } from "../lib/async.js";
import { emailProvider } from "../lib/mailer.js";
import { paymentsSimulated } from "../lib/razorpay.js";

export const metaRouter = Router();

metaRouter.get(
  "/health",
  handler(async (_req, res) => {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ ok: true, time: new Date().toISOString() });
  }),
);

/** Public, non-secret settings the browser needs. */
metaRouter.get("/config", (_req, res) => {
  const e = env();
  res.json({
    googleClientId: e.GOOGLE_CLIENT_ID ?? null,
    razorpayKeyId: e.RAZORPAY_KEY_ID ?? null,
    uploadsEnabled: Boolean(e.BLOB_READ_WRITE_TOKEN),
    emailEnabled: emailProvider(e) !== null,
    paymentsSimulated: paymentsSimulated(),
  });
});

metaRouter.get(
  "/sports",
  handler(async (_req, res) => {
    const sports = await prisma.sport.findMany({ orderBy: { name: "asc" }, select: { id: true, slug: true, name: true } });
    res.set("Cache-Control", "public, max-age=300");
    res.json({ sports });
  }),
);
