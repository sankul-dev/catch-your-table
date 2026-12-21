import { env } from "../env.js";

export interface Mail {
  to: string;
  subject: string;
  html: string;
  text: string;
}

/** Sends through Resend when RESEND_API_KEY is set; otherwise logs (dev and tests). */
export async function sendMail(mail: Mail): Promise<void> {
  const { RESEND_API_KEY, EMAIL_FROM, NODE_ENV } = env();
  if (!RESEND_API_KEY) {
    if (NODE_ENV !== "test") console.info(`[mail:dev] to=${mail.to} subject="${mail.subject}"\n${mail.text}`);
    outbox.push(mail);
    return;
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: EMAIL_FROM, to: [mail.to], subject: mail.subject, html: mail.html, text: mail.text }),
  });
  if (!res.ok) {
    console.error("Email send failed", res.status, await res.text().catch(() => ""));
  }
}

/** Captured mails when no provider is configured; used by tests. */
export const outbox: Mail[] = [];

export const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
