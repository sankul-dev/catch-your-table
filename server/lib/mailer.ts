import nodemailer, { type Transporter } from "nodemailer";
import { env, type Env } from "../env.js";

export interface Mail {
  to: string;
  subject: string;
  html: string;
  text: string;
}

type Provider = "smtp" | "resend" | null;

/** SMTP (e.g. a Gmail app password) wins over Resend; with neither, mail is only logged. */
export function emailProvider(e: Env = env()): Provider {
  if (e.SMTP_HOST && e.SMTP_USER && e.SMTP_PASS) return "smtp";
  if (e.RESEND_API_KEY) return "resend";
  return null;
}

function fromAddress(e: Env): string {
  if (e.EMAIL_FROM) return e.EMAIL_FROM;
  if (emailProvider(e) === "smtp") return `Catch Your Table <${e.SMTP_USER}>`;
  return "Catch Your Table <no-reply@catchyourtable.in>";
}

let transporter: Transporter | undefined;
function smtp(e: Env): Transporter {
  transporter ??= nodemailer.createTransport({
    host: e.SMTP_HOST,
    port: e.SMTP_PORT,
    secure: e.SMTP_PORT === 465,
    auth: { user: e.SMTP_USER, pass: e.SMTP_PASS },
  });
  return transporter;
}

/** Sends a mail. Failures are logged, never thrown, so a mail problem can't break a booking. */
export async function sendMail(mail: Mail): Promise<void> {
  const e = env();
  const provider = emailProvider(e);
  if (!provider) {
    if (e.NODE_ENV !== "test") console.info(`[mail:dev] to=${mail.to} subject="${mail.subject}"\n${mail.text}`);
    outbox.push(mail);
    return;
  }
  const from = fromAddress(e);
  try {
    if (provider === "smtp") {
      await smtp(e).sendMail({ from, to: mail.to, subject: mail.subject, html: mail.html, text: mail.text });
      return;
    }
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${e.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [mail.to], subject: mail.subject, html: mail.html, text: mail.text }),
    });
    if (!res.ok) console.error("Email send failed", res.status, await res.text().catch(() => ""));
  } catch (err) {
    console.error("Email send failed", err instanceof Error ? err.message : err);
  }
}

/** Captured mails when no provider is configured; used by tests. */
export const outbox: Mail[] = [];

export const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
