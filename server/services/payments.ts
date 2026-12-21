import { prisma } from "../db.js";
import { env } from "../env.js";
import type { Booking, Payment } from "../generated/prisma/client.js";
import { HttpError, badRequest } from "../lib/errors.js";
import { escapeHtml, sendMail } from "../lib/mailer.js";
import { createOrder, fetchPayment, paymentsSimulated, razorpayConfigured, refundPayment, verifyCheckoutSignature } from "../lib/razorpay.js";
import { confirmBooking, firstSlotStart, refundPctForPlayerCancel } from "./bookings.js";
import { utcToLocal } from "./time.js";

export type PaymentStart =
  | { mode: "razorpay"; keyId: string; orderId: string; amount: number; currency: "INR" }
  | { mode: "simulated"; amount: number; currency: "INR" };

export async function startPayment(booking: Booking & { venue: { name: string } }): Promise<PaymentStart> {
  if (booking.status !== "PENDING_PAYMENT") throw badRequest("This booking isn't waiting for payment");
  if (!booking.holdExpiresAt || booking.holdExpiresAt <= new Date()) throw new HttpError(410, "HOLD_EXPIRED", "Your 10-minute hold has expired. Please choose your slots again.");

  if (razorpayConfigured()) {
    const existing = await prisma.payment.findFirst({ where: { bookingId: booking.id, status: "CREATED", amountPaise: booking.totalPaise }, orderBy: { createdAt: "desc" } });
    let orderId = existing?.providerOrderId;
    if (!orderId) {
      const order = await createOrder(booking.totalPaise, booking.code, { bookingId: booking.id, venue: booking.venue.name.slice(0, 200) });
      await prisma.payment.create({ data: { bookingId: booking.id, providerOrderId: order.id, amountPaise: booking.totalPaise, status: "CREATED" } });
      orderId = order.id;
    }
    return { mode: "razorpay", keyId: env().RAZORPAY_KEY_ID!, orderId, amount: booking.totalPaise, currency: "INR" };
  }
  if (paymentsSimulated()) return { mode: "simulated", amount: booking.totalPaise, currency: "INR" };
  throw new HttpError(503, "PAYMENTS_UNAVAILABLE", "Online payments are not set up yet. Please try again later.");
}

/** Called after Razorpay Checkout succeeds in the browser. */
export async function verifyAndConfirm(bookingId: string, orderId: string, paymentId: string, signature: string) {
  const payment = await prisma.payment.findUnique({ where: { providerOrderId: orderId } });
  if (!payment || payment.bookingId !== bookingId) throw badRequest("Payment doesn't match this booking");
  if (!verifyCheckoutSignature(orderId, paymentId, signature)) throw badRequest("Payment verification failed");
  // Confirm the captured amount with Razorpay itself rather than trusting the browser.
  const remote = await fetchPayment(paymentId);
  if (remote.order_id !== orderId || remote.amount !== payment.amountPaise) throw badRequest("Payment details don't match");
  if (remote.status !== "captured" && remote.status !== "authorized") throw badRequest("Payment was not completed");
  return markPaid(payment, paymentId, remote.method ?? null, remote);
}

/** Records a successful payment and confirms the booking (idempotent; used by verify and webhooks). */
export async function markPaid(payment: Payment, providerPaymentId: string, method: string | null, raw: unknown) {
  if (payment.status !== "CAPTURED") {
    await prisma.payment.update({
      where: { id: payment.id },
      data: { status: "CAPTURED", providerPaymentId, method, raw: raw as object },
    });
  }
  const result = await confirmBooking(payment.bookingId);
  if (result.outcome === "slots_lost") {
    const fresh = await prisma.payment.findUniqueOrThrow({ where: { id: payment.id } });
    await issueRefund(fresh, fresh.amountPaise, "Slot no longer available after payment window expired");
    await prisma.booking.update({ where: { id: payment.bookingId }, data: { status: "CANCELLED", cancelledAt: new Date(), cancelReason: "Slot taken before payment completed; refunded in full" } });
    return { status: "refunded" as const };
  }
  if (result.outcome === "confirmed") await sendConfirmationEmail(payment.bookingId);
  return { status: "confirmed" as const };
}

export async function simulatePayment(bookingId: string) {
  if (!paymentsSimulated()) throw new HttpError(403, "FORBIDDEN", "Simulated payments are disabled");
  const booking = await prisma.booking.findUniqueOrThrow({ where: { id: bookingId } });
  const orderId = `sim_order_${booking.id}`;
  const payment =
    (await prisma.payment.findUnique({ where: { providerOrderId: orderId } })) ??
    (await prisma.payment.create({ data: { bookingId, provider: "simulated", providerOrderId: orderId, amountPaise: booking.totalPaise } }));
  return markPaid(payment, `sim_pay_${booking.id}`, "simulated", { simulated: true });
}

export async function issueRefund(payment: Payment, amountPaise: number, reason: string) {
  if (amountPaise <= 0) return null;
  if (!payment.providerPaymentId) throw new HttpError(500, "INTERNAL", "Payment has no reference to refund");
  if (payment.provider === "simulated") {
    const refund = await prisma.refund.create({ data: { paymentId: payment.id, amountPaise, status: "PROCESSED", reason, providerRefundId: `sim_rfnd_${payment.id}_${Date.now()}` } });
    await updatePaymentRefundStatus(payment.id);
    return refund;
  }
  const remote = await refundPayment(payment.providerPaymentId, amountPaise, { reason: reason.slice(0, 200) });
  const refund = await prisma.refund.create({
    data: { paymentId: payment.id, amountPaise, reason, providerRefundId: remote.id, status: remote.status === "processed" ? "PROCESSED" : remote.status === "failed" ? "FAILED" : "PENDING" },
  });
  await updatePaymentRefundStatus(payment.id);
  return refund;
}

export async function updatePaymentRefundStatus(paymentId: string) {
  const p = await prisma.payment.findUniqueOrThrow({ where: { id: paymentId }, include: { refunds: true } });
  const refunded = p.refunds.filter((r) => r.status !== "FAILED").reduce((s, r) => s + r.amountPaise, 0);
  const status = refunded <= 0 ? "CAPTURED" : refunded >= p.amountPaise ? "REFUNDED" : "PARTIALLY_REFUNDED";
  if (p.status !== status) await prisma.payment.update({ where: { id: p.id }, data: { status } });
}

export function capturedPayment(payments: Payment[]): Payment | undefined {
  return payments.find((p) => p.status === "CAPTURED" || p.status === "PARTIALLY_REFUNDED");
}

/**
 * Cancels a booking. Players get a refund under the venue's policy; a venue or admin
 * cancellation always refunds in full.
 */
export async function cancelBooking(bookingId: string, by: "player" | "venue" | "admin", reason: string | null, now = new Date()) {
  const booking = await prisma.booking.findUnique({ where: { id: bookingId }, include: { slots: true, payments: true, venue: true } });
  if (!booking) throw badRequest("Booking not found");
  if (booking.status === "CANCELLED" || booking.status === "EXPIRED") throw badRequest("This booking is already cancelled");

  if (booking.status === "PENDING_PAYMENT") {
    await prisma.$transaction([
      prisma.bookingSlot.updateMany({ where: { bookingId }, data: { active: false } }),
      prisma.booking.update({ where: { id: bookingId }, data: { status: "CANCELLED", cancelledAt: now, cancelReason: reason ?? "Cancelled before payment", holdExpiresAt: null } }),
    ]);
    return { refundPaise: 0, refundPct: 0 };
  }

  const start = firstSlotStart(booking.slots);
  let pct: number;
  if (by === "player") {
    const p = refundPctForPlayerCancel(booking.venue, start, now);
    if (p === null) throw badRequest("This booking has already started and can't be cancelled");
    pct = p;
  } else {
    pct = 100;
  }

  const payment = capturedPayment(booking.payments);
  const alreadyRefunded = payment ? (await prisma.refund.findMany({ where: { paymentId: payment.id, status: { not: "FAILED" } } })).reduce((s, r) => s + r.amountPaise, 0) : 0;
  const refundable = payment ? payment.amountPaise - alreadyRefunded : 0;
  const refundPaise = Math.min(refundable, Math.round((booking.totalPaise * pct) / 100));

  // Free the slots first so the court can be rebooked even if the refund call is slow.
  const updated = await prisma.$transaction(async (tx) => {
    const res = await tx.booking.updateMany({
      where: { id: bookingId, status: "CONFIRMED" },
      data: { status: "CANCELLED", cancelledAt: now, cancelReason: reason ?? (by === "player" ? "Cancelled by player" : by === "venue" ? "Cancelled by venue" : "Cancelled by admin") },
    });
    if (res.count) await tx.bookingSlot.updateMany({ where: { bookingId }, data: { active: false } });
    return res.count;
  });
  if (!updated) throw badRequest("This booking can no longer be cancelled");

  if (payment && refundPaise > 0) {
    await issueRefund(payment, refundPaise, reason ?? `Cancelled by ${by}`);
  }
  await sendCancellationEmail(bookingId, refundPaise, by);
  return { refundPaise, refundPct: pct };
}

// ---------- Emails ----------

function fmtINR(paise: number) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(paise / 100);
}

async function bookingForEmail(bookingId: string) {
  return prisma.booking.findUniqueOrThrow({
    where: { id: bookingId },
    include: { user: true, venue: true, slots: { include: { court: { include: { sport: true } } }, orderBy: { startsAt: "asc" } } },
  });
}

function slotLines(b: Awaited<ReturnType<typeof bookingForEmail>>) {
  return b.slots.map((s) => {
    const st = utcToLocal(s.startsAt, b.venue.timezone);
    const en = utcToLocal(s.endsAt, b.venue.timezone);
    const fmt = (m: number) => {
      const h = Math.floor(m / 60) % 24;
      return `${h % 12 === 0 ? 12 : h % 12}:${String(m % 60).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
    };
    const day = new Intl.DateTimeFormat("en-IN", { timeZone: b.venue.timezone, weekday: "short", day: "numeric", month: "short", year: "numeric" }).format(s.startsAt);
    return `${day}, ${fmt(st.minutes)} – ${fmt(en.minutes)} · ${s.court.name} (${s.court.sport.name})`;
  });
}

export async function sendConfirmationEmail(bookingId: string) {
  const b = await bookingForEmail(bookingId);
  const lines = slotLines(b);
  const link = `${env().APP_URL}/bookings/${b.id}`;
  await sendMail({
    to: b.user.email,
    subject: `Booking confirmed: ${b.venue.name} (${b.code})`,
    text: `Hi ${b.user.name},\n\nYour booking at ${b.venue.name} is confirmed.\n\nBooking code: ${b.code}\n${lines.join("\n")}\nTotal paid: ${fmtINR(b.totalPaise)}\n\nAddress: ${b.venue.addressLine}, ${b.venue.city}\n\nView or cancel: ${link}\n\nHave a great game!\nCatch Your Table`,
    html: `<p>Hi ${escapeHtml(b.user.name)},</p><p>Your booking at <strong>${escapeHtml(b.venue.name)}</strong> is confirmed.</p><p style="font-size:20px;font-weight:bold;letter-spacing:1px">${b.code}</p><ul>${lines.map((l) => `<li>${escapeHtml(l)}</li>`).join("")}</ul><p>Total paid: <strong>${fmtINR(b.totalPaise)}</strong></p><p>${escapeHtml(b.venue.addressLine)}, ${escapeHtml(b.venue.city)}</p><p><a href="${link}">View or cancel your booking</a></p><p>Have a great game!<br/>Catch Your Table</p>`,
  });
}

export async function sendCancellationEmail(bookingId: string, refundPaise: number, by: "player" | "venue" | "admin") {
  const b = await bookingForEmail(bookingId);
  if (b.source !== "ONLINE") return;
  const who = by === "player" ? "You cancelled" : by === "venue" ? "The venue cancelled" : "We cancelled";
  const refundLine = refundPaise > 0 ? `A refund of ${fmtINR(refundPaise)} has been started. It usually reaches your account within 5–7 working days.` : "No refund is due under the venue's cancellation policy.";
  await sendMail({
    to: b.user.email,
    subject: `Booking cancelled: ${b.venue.name} (${b.code})`,
    text: `Hi ${b.user.name},\n\n${who} your booking ${b.code} at ${b.venue.name}.\n${slotLines(b).join("\n")}\n\n${refundLine}\n\nCatch Your Table`,
    html: `<p>Hi ${escapeHtml(b.user.name)},</p><p>${who} your booking <strong>${b.code}</strong> at ${escapeHtml(b.venue.name)}.</p><ul>${slotLines(b).map((l) => `<li>${escapeHtml(l)}</li>`).join("")}</ul><p>${refundLine}</p><p>Catch Your Table</p>`,
  });
}
