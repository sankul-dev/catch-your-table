import { afterEach, describe, expect, it, vi } from "vitest";
import nodemailer from "nodemailer";

const sent: unknown[] = [];
vi.spyOn(nodemailer, "createTransport").mockImplementation(
  () => ({ sendMail: async (m: unknown) => void sent.push(m) }) as unknown as ReturnType<typeof nodemailer.createTransport>,
);

const { resetEnvCache, env } = await import("../../server/env.js");
const { emailProvider, sendMail, outbox } = await import("../../server/lib/mailer.js");

const SMTP = { SMTP_HOST: "smtp.gmail.com", SMTP_USER: "owner@gmail.com", SMTP_PASS: "app-password" };

function withEnv(vars: Record<string, string>) {
  for (const [k, v] of Object.entries(vars)) vi.stubEnv(k, v);
  resetEnvCache();
}

afterEach(() => {
  vi.unstubAllEnvs();
  resetEnvCache();
  sent.length = 0;
});

describe("mailer", () => {
  it("only logs when no provider is set", async () => {
    expect(emailProvider()).toBeNull();
    const before = outbox.length;
    await sendMail({ to: "a@b.in", subject: "Hi", html: "<p>Hi</p>", text: "Hi" });
    expect(outbox.length).toBe(before + 1);
  });

  it("prefers SMTP over Resend and sends from the SMTP account", async () => {
    withEnv({ ...SMTP, RESEND_API_KEY: "re_x" });
    expect(emailProvider()).toBe("smtp");
    expect(env().SMTP_PORT).toBe(465);
    await sendMail({ to: "player@example.com", subject: "Booked", html: "<p>Booked</p>", text: "Booked" });
    expect(sent).toEqual([
      expect.objectContaining({ from: "Catch Your Table <owner@gmail.com>", to: "player@example.com", subject: "Booked" }),
    ]);
  });

  it("needs host, user and password for SMTP", () => {
    withEnv({ SMTP_HOST: "smtp.gmail.com", SMTP_USER: "owner@gmail.com" });
    expect(emailProvider()).toBeNull();
    withEnv({ RESEND_API_KEY: "re_x" });
    expect(emailProvider()).toBe("resend");
  });
});
