import { OAuth2Client } from "google-auth-library";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { prisma } from "../../server/db.js";
import { resetEnvCache } from "../../server/env.js";
import { outbox } from "../../server/lib/mailer.js";
import { agent, app, signUp } from "./helpers.js";
import request from "supertest";

describe("registration", () => {
  it("creates an account, sets a secure session cookie and never returns the password hash", async () => {
    const a = agent();
    const res = await a.post("/api/auth/register").send({ name: "Asha Rao", email: "Asha@Example.com ", password: "secret123" }).expect(201);
    expect(res.body.user).toMatchObject({ name: "Asha Rao", email: "asha@example.com", role: "PLAYER", hasPassword: true });
    expect(JSON.stringify(res.body)).not.toContain("passwordHash");
    const cookie = res.headers["set-cookie"]?.[0] ?? "";
    expect(cookie).toMatch(/cyt_session=/);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
    const me = await a.get("/api/auth/me").expect(200);
    expect(me.body.user.email).toBe("asha@example.com");
  });

  it("stores a bcrypt hash, not the password", async () => {
    await signUp(agent(), { email: "hash@example.com", password: "mypassword1" });
    const u = await prisma.user.findUniqueOrThrow({ where: { email: "hash@example.com" } });
    expect(u.passwordHash).toMatch(/^\$2[aby]\$12\$/);
    expect(u.passwordHash).not.toContain("mypassword1");
  });

  it("rejects duplicate emails case-insensitively", async () => {
    await signUp(agent(), { email: "dup@example.com" });
    const res = await request(app).post("/api/auth/register").send({ name: "Other", email: "DUP@example.com", password: "password123" }).expect(409);
    expect(res.body.error.code).toBe("CONFLICT");
  });

  it("validates input and reports field errors", async () => {
    const res = await request(app).post("/api/auth/register").send({ name: "A", email: "nope", password: "short" }).expect(400);
    expect(res.body.error.fields).toHaveProperty("name");
    expect(res.body.error.fields).toHaveProperty("email");
    expect(res.body.error.fields).toHaveProperty("password");
  });

  it("does not allow self-registration as ADMIN", async () => {
    await request(app).post("/api/auth/register").send({ name: "Sneaky", email: "s@example.com", password: "password123", role: "ADMIN" }).expect(400);
  });

  it("allows registering as a venue owner", async () => {
    const { user } = await signUp(agent(), { role: "OWNER" });
    expect(user.role).toBe("OWNER");
  });
});

describe("login and logout", () => {
  it("signs in with the right password and rejects the wrong one with the same message as an unknown email", async () => {
    await signUp(agent(), { email: "login@example.com", password: "rightpass1" });
    const wrong = await request(app).post("/api/auth/login").send({ email: "login@example.com", password: "wrongpass1" }).expect(401);
    const unknown = await request(app).post("/api/auth/login").send({ email: "ghost@example.com", password: "wrongpass1" }).expect(401);
    expect(wrong.body.error.message).toBe(unknown.body.error.message);
    const a = agent();
    await a.post("/api/auth/login").send({ email: "LOGIN@example.com", password: "rightpass1" }).expect(200);
    expect((await a.get("/api/auth/me")).body.user.email).toBe("login@example.com");
  });

  it("blocks disabled accounts", async () => {
    await signUp(agent(), { email: "off@example.com", password: "password123" });
    await prisma.user.update({ where: { email: "off@example.com" }, data: { disabled: true } });
    await request(app).post("/api/auth/login").send({ email: "off@example.com", password: "password123" }).expect(403);
  });

  it("logout clears the session", async () => {
    const { agent: a } = await signUp();
    await a.post("/api/auth/logout").expect(204);
    expect((await a.get("/api/auth/me")).body.user).toBeNull();
  });

  it("ignores forged or tampered session cookies", async () => {
    const res = await request(app).get("/api/auth/me").set("Cookie", "cyt_session=eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ4In0.bad").expect(200);
    expect(res.body.user).toBeNull();
  });
});

describe("mobile app sessions", () => {
  it("returns a session token only to the mobile app, and accepts it as a Bearer token", async () => {
    await signUp(agent(), { email: "phone@example.com", password: "password123" });
    const web = await request(app).post("/api/auth/login").send({ email: "phone@example.com", password: "password123" }).expect(200);
    expect(web.body.token).toBeUndefined();
    const mobile = await request(app)
      .post("/api/auth/login")
      .set("X-CYT-Client", "mobile")
      .send({ email: "phone@example.com", password: "password123" })
      .expect(200);
    expect(typeof mobile.body.token).toBe("string");
    const me = await request(app).get("/api/auth/me").set("Authorization", `Bearer ${mobile.body.token}`).expect(200);
    expect(me.body.user.email).toBe("phone@example.com");
    const bad = await request(app).get("/api/auth/me").set("Authorization", "Bearer not-a-token").expect(200);
    expect(bad.body.user).toBeNull();
  });

  it("stops accepting an old Bearer token after the password changes", async () => {
    await signUp(agent(), { email: "rotate@example.com", password: "password123" });
    const login = await request(app).post("/api/auth/login").set("X-CYT-Client", "mobile").send({ email: "rotate@example.com", password: "password123" });
    const old = login.body.token as string;
    const changed = await request(app)
      .post("/api/auth/change-password")
      .set("X-CYT-Client", "mobile")
      .set("Authorization", `Bearer ${old}`)
      .send({ currentPassword: "password123", newPassword: "newpassword456" })
      .expect(200);
    expect(typeof changed.body.token).toBe("string");
    expect((await request(app).get("/api/auth/me").set("Authorization", `Bearer ${old}`)).body.user).toBeNull();
    expect((await request(app).get("/api/auth/me").set("Authorization", `Bearer ${changed.body.token}`)).body.user.email).toBe("rotate@example.com");
  });
});

describe("profile and password", () => {
  it("requires sign-in to update the profile", async () => {
    await request(app).patch("/api/auth/me").send({ name: "X Y" }).expect(401);
  });

  it("updates name and normalises the Indian mobile number", async () => {
    const { agent: a } = await signUp();
    const res = await a.patch("/api/auth/me").send({ name: "New Name", phone: "98765 43210" }).expect(200);
    expect(res.body.user).toMatchObject({ name: "New Name", phone: "+919876543210" });
    await a.patch("/api/auth/me").send({ phone: "12345" }).expect(400);
  });

  it("changing the password signs out other sessions but keeps this one", async () => {
    const { agent: a, user } = await signUp(agent(), { password: "oldpass123" });
    const other = agent();
    await other.post("/api/auth/login").send({ email: user.email, password: "oldpass123" }).expect(200);
    await a.post("/api/auth/change-password").send({ currentPassword: "wrong", newPassword: "newpass123" }).expect(400);
    await a.post("/api/auth/change-password").send({ currentPassword: "oldpass123", newPassword: "newpass123" }).expect(200);
    expect((await a.get("/api/auth/me")).body.user).not.toBeNull();
    expect((await other.get("/api/auth/me")).body.user).toBeNull();
    await request(app).post("/api/auth/login").send({ email: user.email, password: "newpass123" }).expect(200);
  });
});

describe("password reset", () => {
  it("responds the same for unknown emails and sends nothing", async () => {
    const res = await request(app).post("/api/auth/forgot-password").send({ email: "nobody@example.com" }).expect(200);
    expect(res.body).toEqual({ ok: true });
    expect(outbox).toHaveLength(0);
  });

  it("emails a single-use link that resets the password and expires", async () => {
    const { user } = await signUp(agent(), { password: "before123" });
    await request(app).post("/api/auth/forgot-password").send({ email: user.email }).expect(200);
    expect(outbox).toHaveLength(1);
    const token = /token=([\w-]+)/.exec(outbox[0]!.text)![1]!;
    const a = agent();
    await a.post("/api/auth/reset-password").send({ token, password: "after1234" }).expect(200);
    expect((await a.get("/api/auth/me")).body.user.email).toBe(user.email);
    await request(app).post("/api/auth/reset-password").send({ token, password: "again1234" }).expect(400);
    await request(app).post("/api/auth/login").send({ email: user.email, password: "after1234" }).expect(200);

    await request(app).post("/api/auth/forgot-password").send({ email: user.email }).expect(200);
    const token2 = /token=([\w-]+)/.exec(outbox[1]!.text)![1]!;
    await prisma.passwordResetToken.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });
    await request(app).post("/api/auth/reset-password").send({ token: token2, password: "late12345" }).expect(400);
  });
});

describe("security basics", () => {
  it("rejects state-changing requests from another origin", async () => {
    const res = await request(app).post("/api/auth/login").set("Origin", "https://evil.example").send({ email: "a@b.co", password: "x" }).expect(403);
    expect(res.body.error.code).toBe("BAD_ORIGIN");
  });

  it("rejects form-encoded posts (CSRF via HTML forms)", async () => {
    await request(app).post("/api/auth/logout").type("form").send("a=1").expect(415);
  });

  it("returns JSON 404s for unknown API routes and sets security headers", async () => {
    const res = await request(app).get("/api/does-not-exist").expect(404);
    expect(res.body.error.code).toBe("NOT_FOUND");
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["x-powered-by"]).toBeUndefined();
  });

  it("handles malformed JSON gracefully", async () => {
    const res = await request(app).post("/api/auth/login").set("Content-Type", "application/json").send("{bad json").expect(400);
    expect(res.body.error.code).toBe("BAD_JSON");
  });

  it("Google sign-in reports not configured when no client ID is set", async () => {
    await request(app).post("/api/auth/google").send({ credential: "x".repeat(20) }).expect(503);
  });
});

describe("Google sign-in", () => {
  const google = { sub: "google-123", email: "Gita@Example.com", email_verified: true, name: "Gita Iyer" };
  const signIn = () => request(app).post("/api/auth/google").send({ credential: "x".repeat(20) });
  const mockGoogle = (payload: object) =>
    vi.spyOn(OAuth2Client.prototype, "verifyIdToken").mockImplementation(async () => ({ getPayload: () => payload }) as never);

  beforeEach(() => {
    process.env.GOOGLE_CLIENT_ID = "web-client.apps.googleusercontent.com";
    resetEnvCache();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    delete process.env.GOOGLE_CLIENT_ID;
    resetEnvCache();
  });

  it("gives the mobile app a working session token, and browsers only a cookie", async () => {
    const verify = mockGoogle(google);
    const res = await signIn().set("X-CYT-Client", "mobile").expect(200);
    expect(verify).toHaveBeenCalledWith(expect.objectContaining({ audience: "web-client.apps.googleusercontent.com" }));
    expect(res.body.user).toMatchObject({ email: "gita@example.com", name: "Gita Iyer", role: "PLAYER", hasPassword: false });
    const me = await request(app).get("/api/auth/me").set("Authorization", `Bearer ${res.body.token}`).expect(200);
    expect(me.body.user.id).toBe(res.body.user.id);

    const browser = await signIn().expect(200);
    expect(browser.body.user.id).toBe(res.body.user.id);
    expect(browser.body.token).toBeUndefined();
  });

  it("signs in to the existing account with the same email", async () => {
    await signUp(agent(), { email: "gita@example.com" });
    mockGoogle(google);
    const res = await signIn().expect(200);
    expect(res.body.user.hasPassword).toBe(true);
    expect(await prisma.user.count({ where: { email: "gita@example.com" } })).toBe(1);
  });

  it("rejects bad tokens and unverified Google emails", async () => {
    vi.spyOn(OAuth2Client.prototype, "verifyIdToken").mockImplementation(async () => {
      throw new Error("Wrong recipient");
    });
    await signIn().expect(401);
    vi.restoreAllMocks();
    mockGoogle({ ...google, email_verified: false });
    await signIn().expect(401);
  });
});

describe("meta and contact", () => {
  it("health check reaches the database", async () => {
    expect((await request(app).get("/api/health").expect(200)).body.ok).toBe(true);
  });

  it("lists seeded sports", async () => {
    const res = await request(app).get("/api/sports").expect(200);
    expect(res.body.sports.map((s: { slug: string }) => s.slug)).toContain("badminton");
  });

  it("stores valid contact messages and validates bad ones", async () => {
    await request(app).post("/api/contact").send({ name: "Ravi", email: "ravi@example.com", topic: "Feedback", message: "Love the site, keep going!" }).expect(201);
    await request(app).post("/api/contact").send({ name: "Ravi", email: "ravi@example.com", topic: "Spam", message: "hi" }).expect(400);
    expect(await prisma.contactMessage.count()).toBe(1);
  });
});
