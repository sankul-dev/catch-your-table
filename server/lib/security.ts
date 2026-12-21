import type { RequestHandler } from "express";
import { env } from "../env.js";
import { HttpError } from "./errors.js";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * CSRF defence for cookie sessions: state-changing requests must be JSON and,
 * when the browser sends an Origin header, it must be our own site.
 * Webhooks are exempt (they are verified by signature instead).
 */
export const csrfGuard: RequestHandler = (req, _res, next) => {
  if (SAFE_METHODS.has(req.method) || req.path.startsWith("/api/webhooks/")) return next();
  const origin = req.get("origin");
  if (origin) {
    const allowed = new URL(env().APP_URL).origin;
    const host = req.get("host");
    const sameHost = host && (origin === `https://${host}` || origin === `http://${host}`);
    if (origin !== allowed && !sameHost) {
      return next(new HttpError(403, "BAD_ORIGIN", "Request blocked: unexpected origin"));
    }
  }
  const type = req.get("content-type") ?? "";
  const hasBody = Number(req.get("content-length") ?? 0) > 0 || req.get("transfer-encoding");
  const isImageUpload = req.path === "/api/owner/uploads" && type.startsWith("image/");
  if (hasBody && !type.includes("application/json") && !isImageUpload) {
    return next(new HttpError(415, "UNSUPPORTED_MEDIA_TYPE", "Requests must be sent as JSON"));
  }
  next();
};
