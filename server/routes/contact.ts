import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { contactSchema } from "../../shared/schemas.js";
import { prisma } from "../db.js";
import { env } from "../env.js";
import { handler } from "../lib/async.js";
import { HttpError } from "../lib/errors.js";

export const contactRouter = Router();

const limiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  skip: () => env().NODE_ENV === "test",
  handler: (_req, _res, next) => next(new HttpError(429, "RATE_LIMITED", "You've sent several messages already. Please try again later.")),
});

contactRouter.post(
  "/",
  limiter,
  handler(async (req, res) => {
    const input = contactSchema.parse(req.body);
    await prisma.contactMessage.create({ data: { ...input, userId: req.user?.id ?? null } });
    res.status(201).json({ ok: true });
  }),
);
