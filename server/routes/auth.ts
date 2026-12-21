import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { OAuth2Client } from "google-auth-library";
import {
  changePasswordSchema,
  forgotPasswordSchema,
  googleLoginSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  updateProfileSchema,
} from "../../shared/schemas.js";
import { prisma } from "../db.js";
import { env } from "../env.js";
import { Prisma } from "../generated/prisma/client.js";
import { handler } from "../lib/async.js";
import { clearSessionCookie, requireAuth, sessionTokenField, setSessionCookie, toPublicUser } from "../lib/auth.js";
import { HttpError, badRequest, conflict, unauthorized } from "../lib/errors.js";
import { escapeHtml, sendMail } from "../lib/mailer.js";

const BCRYPT_ROUNDS = 12;
const RESET_TTL_MS = 60 * 60 * 1000;
// A real hash to compare against when the email doesn't exist, so timing doesn't reveal accounts.
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password-0", BCRYPT_ROUNDS);

export const authRouter = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  skip: () => env().NODE_ENV === "test",
  handler: (_req, _res, next) =>
    next(new HttpError(429, "RATE_LIMITED", "Too many attempts. Please wait a few minutes and try again.")),
});

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

authRouter.post(
  "/register",
  authLimiter,
  handler(async (req, res) => {
    const input = registerSchema.parse(req.body);
    const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
    try {
      const user = await prisma.user.create({
        data: { name: input.name, email: input.email, passwordHash, role: input.role },
      });
      const token = await setSessionCookie(res, user);
      res.status(201).json({ user: toPublicUser(user), ...sessionTokenField(req, token) });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
        throw conflict("An account with this email already exists. Try signing in instead.");
      }
      throw err;
    }
  }),
);

authRouter.post(
  "/login",
  authLimiter,
  handler(async (req, res) => {
    const input = loginSchema.parse(req.body);
    const user = await prisma.user.findUnique({ where: { email: input.email } });
    const ok = await bcrypt.compare(input.password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !user.passwordHash || !ok) {
      if (user && !user.passwordHash && user.googleId) {
        throw unauthorized("This account uses Google sign-in. Continue with Google instead.");
      }
      throw unauthorized("Incorrect email or password");
    }
    if (user.disabled) throw new HttpError(403, "ACCOUNT_DISABLED", "This account has been disabled. Contact support.");
    const token = await setSessionCookie(res, user);
    res.json({ user: toPublicUser(user), ...sessionTokenField(req, token) });
  }),
);

let googleClient: OAuth2Client | undefined;

authRouter.post(
  "/google",
  authLimiter,
  handler(async (req, res) => {
    const clientId = env().GOOGLE_CLIENT_ID;
    if (!clientId) throw new HttpError(503, "NOT_CONFIGURED", "Google sign-in is not available yet");
    const input = googleLoginSchema.parse(req.body);
    googleClient ??= new OAuth2Client(clientId);
    let payload;
    try {
      const ticket = await googleClient.verifyIdToken({ idToken: input.credential, audience: clientId });
      payload = ticket.getPayload();
    } catch {
      throw unauthorized("Google sign-in failed. Please try again.");
    }
    if (!payload?.sub || !payload.email || !payload.email_verified) {
      throw unauthorized("Your Google account email is not verified");
    }
    const email = payload.email.toLowerCase();
    let user = await prisma.user.findUnique({ where: { googleId: payload.sub } });
    if (!user) {
      const existing = await prisma.user.findUnique({ where: { email } });
      user = existing
        ? await prisma.user.update({
            where: { id: existing.id },
            data: { googleId: payload.sub, emailVerified: true, avatarUrl: existing.avatarUrl ?? payload.picture ?? null },
          })
        : await prisma.user.create({
            data: {
              email,
              googleId: payload.sub,
              name: payload.name?.slice(0, 80) || email.split("@")[0]!,
              avatarUrl: payload.picture ?? null,
              emailVerified: true,
              role: input.role ?? "PLAYER",
            },
          });
    }
    if (user.disabled) throw new HttpError(403, "ACCOUNT_DISABLED", "This account has been disabled. Contact support.");
    const token = await setSessionCookie(res, user);
    res.json({ user: toPublicUser(user), ...sessionTokenField(req, token) });
  }),
);

authRouter.post("/logout", (_req, res) => {
  clearSessionCookie(res);
  res.status(204).end();
});

authRouter.get("/me", (req, res) => {
  res.json({ user: req.user ? toPublicUser(req.user) : null });
});

authRouter.patch(
  "/me",
  requireAuth,
  handler(async (req, res) => {
    const input = updateProfileSchema.parse(req.body);
    const user = await prisma.user.update({
      where: { id: req.user!.id },
      data: { name: input.name, phone: input.phone },
    });
    res.json({ user: toPublicUser(user) });
  }),
);

/** A player who also runs a venue can switch their account to a venue owner account. */
authRouter.post(
  "/become-owner",
  requireAuth,
  handler(async (req, res) => {
    const current = req.user!;
    if (current.role !== "PLAYER") {
      res.json({ user: toPublicUser(current) });
      return;
    }
    const user = await prisma.user.update({ where: { id: current.id }, data: { role: "OWNER" } });
    res.json({ user: toPublicUser(user) });
  }),
);

authRouter.post(
  "/change-password",
  requireAuth,
  authLimiter,
  handler(async (req, res) => {
    const input = changePasswordSchema.parse(req.body);
    const current = req.user!;
    if (!current.passwordHash || !(await bcrypt.compare(input.currentPassword, current.passwordHash))) {
      throw badRequest("Current password is incorrect", { currentPassword: "Current password is incorrect" });
    }
    const user = await prisma.user.update({
      where: { id: current.id },
      data: { passwordHash: await bcrypt.hash(input.newPassword, BCRYPT_ROUNDS), tokenVersion: { increment: 1 } },
    });
    const token = await setSessionCookie(res, user); // other devices are signed out, this one stays in
    res.json({ user: toPublicUser(user), ...sessionTokenField(req, token) });
  }),
);

authRouter.post(
  "/forgot-password",
  authLimiter,
  handler(async (req, res) => {
    const { email } = forgotPasswordSchema.parse(req.body);
    const user = await prisma.user.findUnique({ where: { email } });
    if (user && !user.disabled) {
      const token = randomBytes(32).toString("base64url");
      await prisma.passwordResetToken.create({
        data: { userId: user.id, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + RESET_TTL_MS) },
      });
      const link = `${env().APP_URL}/reset-password?token=${token}`;
      await sendMail({
        to: user.email,
        subject: "Reset your Catch Your Table password",
        text: `Hi ${user.name},\n\nUse this link to set a new password. It expires in 1 hour.\n${link}\n\nIf you didn't ask for this, you can ignore this email.`,
        html: `<p>Hi ${escapeHtml(user.name)},</p><p>Use the button below to set a new password. The link expires in 1 hour.</p><p><a href="${link}" style="background:#0f766e;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none">Reset password</a></p><p>If you didn't ask for this, you can ignore this email.</p>`,
      });
    }
    // Same answer whether or not the account exists.
    res.json({ ok: true });
  }),
);

authRouter.post(
  "/reset-password",
  authLimiter,
  handler(async (req, res) => {
    const input = resetPasswordSchema.parse(req.body);
    const record = await prisma.passwordResetToken.findUnique({ where: { tokenHash: hashToken(input.token) } });
    if (!record || record.usedAt || record.expiresAt < new Date()) {
      throw badRequest("This reset link is invalid or has expired. Please request a new one.");
    }
    const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
    const [user] = await prisma.$transaction([
      prisma.user.update({
        where: { id: record.userId },
        data: { passwordHash, tokenVersion: { increment: 1 } },
      }),
      prisma.passwordResetToken.update({ where: { id: record.id }, data: { usedAt: new Date() } }),
    ]);
    const token = await setSessionCookie(res, user);
    res.json({ user: toPublicUser(user), ...sessionTokenField(req, token) });
  }),
);
