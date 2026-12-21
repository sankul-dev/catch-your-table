import cookieParser from "cookie-parser";
import express from "express";
import helmet from "helmet";
import { loadUser } from "./lib/auth.js";
import { errorHandler, notFoundHandler } from "./lib/errors.js";
import { csrfGuard } from "./lib/security.js";
import { authRouter } from "./routes/auth.js";
import { contactRouter } from "./routes/contact.js";
import { metaRouter } from "./routes/meta.js";

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", 1);
  app.use(helmet());
  app.use(express.json({ limit: "100kb" }));
  app.use(cookieParser());
  app.use(csrfGuard);
  app.use(loadUser);
  app.use((_req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });

  app.use("/api", metaRouter);
  app.use("/api/auth", authRouter);
  app.use("/api/contact", contactRouter);

  app.use("/api", notFoundHandler);
  app.use(errorHandler);
  return app;
}
