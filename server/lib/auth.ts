import type { Request, RequestHandler, Response } from "express";
import { SignJWT, jwtVerify } from "jose";
import { prisma } from "../db.js";
import { env, isProd } from "../env.js";
import type { User } from "../generated/prisma/client.js";
import type { PublicUser, Role } from "../../shared/types.js";
import { forbidden, unauthorized } from "./errors.js";

export const SESSION_COOKIE = "cyt_session";
const SESSION_DAYS = 30;

const secret = () => new TextEncoder().encode(env().JWT_SECRET);

export async function createSessionToken(user: Pick<User, "id" | "tokenVersion">) {
  return new SignJWT({ v: user.tokenVersion })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DAYS}d`)
    .sign(secret());
}

export async function setSessionCookie(res: Response, user: Pick<User, "id" | "tokenVersion">) {
  const token = await createSessionToken(user);
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: isProd(),
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DAYS * 24 * 60 * 60 * 1000,
  });
}

export function clearSessionCookie(res: Response) {
  res.clearCookie(SESSION_COOKIE, { httpOnly: true, secure: isProd(), sameSite: "lax", path: "/" });
}

export function toPublicUser(user: User): PublicUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    phone: user.phone,
    avatarUrl: user.avatarUrl,
    role: user.role,
    hasPassword: Boolean(user.passwordHash),
    createdAt: user.createdAt.toISOString(),
  };
}

declare module "express-serve-static-core" {
  interface Request {
    user?: User;
  }
}

async function readSession(req: Request): Promise<User | null> {
  const token: unknown = req.cookies?.[SESSION_COOKIE];
  if (typeof token !== "string" || !token) return null;
  try {
    const { payload } = await jwtVerify(token, secret(), { algorithms: ["HS256"] });
    if (!payload.sub) return null;
    const user = await prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user || user.disabled || user.tokenVersion !== payload.v) return null;
    return user;
  } catch {
    return null;
  }
}

/** Attaches req.user when a valid session cookie is present. Never rejects. */
export const loadUser: RequestHandler = async (req, _res, next) => {
  try {
    req.user = (await readSession(req)) ?? undefined;
    next();
  } catch (err) {
    next(err);
  }
};

export const requireAuth: RequestHandler = (req, _res, next) => {
  if (!req.user) return next(unauthorized());
  next();
};

export const requireRole =
  (...roles: Role[]): RequestHandler =>
  (req, _res, next) => {
    if (!req.user) return next(unauthorized());
    if (!roles.includes(req.user.role)) return next(forbidden());
    next();
  };
