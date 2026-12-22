import { Router } from "express";
import { handler } from "../lib/async.js";
import { notFound } from "../lib/errors.js";
import { cityPlaces, placeCities } from "../services/places.js";

/** Real places to play that don't take bookings here. Read-only; see listings/README.md. */
export const placesRouter = Router();

const CACHE = "public, max-age=300, s-maxage=900, stale-while-revalidate=86400";

placesRouter.get(
  "/",
  handler(async (_req, res) => {
    const cities = await placeCities();
    res.set("Cache-Control", CACHE).json({ cities });
  }),
);

placesRouter.get(
  "/:city",
  handler(async (req, res) => {
    const data = await cityPlaces(String(req.params.city));
    if (!data) throw notFound("We don't have listings for that city yet");
    res.set("Cache-Control", CACHE).json(data);
  }),
);
