import cookieParser from "cookie-parser";
import express from "express";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { env } from "./env.js";
import { HttpError } from "./lib/errors.js";
import { loadUser } from "./lib/auth.js";
import { errorHandler, notFoundHandler } from "./lib/errors.js";
import { csrfGuard } from "./lib/security.js";
import { authRouter } from "./routes/auth.js";
import { contactRouter } from "./routes/contact.js";
import { metaRouter } from "./routes/meta.js";
import { ownerRouter } from "./routes/owner.js";
import { placesRouter } from "./routes/places.js";
import { venuesRouter } from "./routes/venues.js";
import { bookingsRouter } from "./routes/bookings.js";
import { webhooksRouter } from "./routes/webhooks.js";
import { reviewsRouter } from "./routes/reviews.js";
import { gamesRouter } from "./routes/games.js";
import { adminRouter } from "./routes/admin.js";
import { coachesRouter } from "./routes/coaches.js";

/** A broad cap on state-changing requests per IP, on top of the stricter sign-in and contact limits. */
const writeLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  limit: 150,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  skip: (req) => req.method === "GET" || req.method === "HEAD" || env().NODE_ENV === "test",
  handler: (_req, _res, next) => next(new HttpError(429, "RATE_LIMITED", "You're doing that too often. Please wait a few minutes and try again.")),
});

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", 1);
  app.use(helmet());
  // Webhooks need the raw body for signature checks, so they go before the JSON parser.
  app.use("/api/webhooks", webhooksRouter);
  app.use(express.json({ limit: "100kb" }));
  app.use(cookieParser());
  app.use(csrfGuard);
  app.use(writeLimiter);
  app.use(loadUser);
  app.use((_req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });

  app.use("/api", metaRouter);
  app.use("/api/auth", authRouter);
  app.use("/api/contact", contactRouter);
  app.use("/api/venues", venuesRouter);
  app.use("/api/places", placesRouter);
  app.use("/api/owner", ownerRouter);
  app.use("/api/bookings", bookingsRouter);
  app.use("/api/reviews", reviewsRouter);
  app.use("/api/games", gamesRouter);
  app.use("/api/coaches", coachesRouter);
  app.use("/api/admin", adminRouter);

  app.use("/api", notFoundHandler);
  app.use(errorHandler);
  return app;
}
