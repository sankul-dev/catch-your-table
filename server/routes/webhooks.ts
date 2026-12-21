import express, { Router } from "express";
import { prisma } from "../db.js";
import { handler } from "../lib/async.js";
import { verifyWebhookSignature } from "../lib/razorpay.js";
import { markPaid, updatePaymentRefundStatus } from "../services/payments.js";

export const webhooksRouter = Router();

interface RazorpayEvent {
  event: string;
  payload: {
    payment?: { entity: { id: string; order_id: string; amount: number; status: string; method?: string } };
    refund?: { entity: { id: string; payment_id: string; amount: number; status: string } };
  };
}

webhooksRouter.post(
  "/razorpay",
  express.raw({ type: "*/*", limit: "1mb" }),
  handler(async (req, res) => {
    const signature = req.get("x-razorpay-signature") ?? "";
    const raw = Buffer.isBuffer(req.body) ? req.body : Buffer.from("");
    if (!signature || !verifyWebhookSignature(raw, signature)) {
      res.status(400).json({ error: { code: "BAD_SIGNATURE", message: "Invalid signature" } });
      return;
    }
    let event: RazorpayEvent;
    try {
      event = JSON.parse(raw.toString("utf8")) as RazorpayEvent;
    } catch {
      res.status(400).json({ error: { code: "BAD_JSON", message: "Invalid payload" } });
      return;
    }

    const pay = event.payload.payment?.entity;
    if (pay && (event.event === "payment.captured" || event.event === "order.paid")) {
      const payment = await prisma.payment.findUnique({ where: { providerOrderId: pay.order_id } });
      if (payment && pay.amount === payment.amountPaise) await markPaid(payment, pay.id, pay.method ?? null, pay);
    } else if (pay && event.event === "payment.failed") {
      await prisma.payment.updateMany({ where: { providerOrderId: pay.order_id, status: "CREATED" }, data: { status: "FAILED", providerPaymentId: pay.id, raw: pay as object } });
    }

    const refund = event.payload.refund?.entity;
    if (refund && event.event.startsWith("refund.")) {
      const status = refund.status === "processed" ? "PROCESSED" : refund.status === "failed" ? "FAILED" : "PENDING";
      const row = await prisma.refund.findUnique({ where: { providerRefundId: refund.id } });
      if (row) {
        await prisma.refund.update({ where: { id: row.id }, data: { status } });
        await updatePaymentRefundStatus(row.paymentId);
      }
    }
    // Always 200 for valid signatures so Razorpay doesn't retry events we chose to ignore.
    res.json({ ok: true });
  }),
);
