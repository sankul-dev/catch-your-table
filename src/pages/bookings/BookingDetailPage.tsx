import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, MapPin, Phone } from "lucide-react";
import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { SlotList, StatusBadge } from "@/components/BookingBits";
import { Alert, EmptyState, PageLoader, Spinner } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { useBooking, type BookingView } from "@/lib/bookings";
import { useConfig } from "@/lib/config";
import { formatDate, formatPaise } from "@/lib/format";
import { useTitle } from "@/lib/useTitle";
import { ReviewForm } from "./ReviewForm";

const METHOD_LABEL: Record<string, string> = { upi: "UPI", card: "Card", netbanking: "Netbanking", wallet: "Wallet", emi: "EMI", paylater: "Pay later", simulated: "Test payment" };
const PAYMENT_STATUS: Record<string, string> = { CAPTURED: "Paid", REFUNDED: "Refunded", PARTIALLY_REFUNDED: "Partly refunded", FAILED: "Failed" };

function BookingQr({ code }: { code: string }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    QRCode.toDataURL(code, { margin: 1, width: 220, color: { dark: "#032b27", light: "#ffffff" } })
      .then(setSrc)
      .catch(() => setSrc(null));
  }, [code]);
  return src ? <img src={src} alt={`QR code for booking ${code}`} className="mx-auto h-44 w-44" /> : <div className="mx-auto h-44 w-44 animate-pulse rounded-lg bg-slate-100" />;
}

export default function BookingDetailPage() {
  const { id = "" } = useParams();
  const [params] = useSearchParams();
  const config = useConfig();
  const { data: b, isPending, isError, error } = useBooking(id);
  const qc = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [msg, setMsg] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  useTitle(b ? `Booking ${b.code}` : "Booking");

  if (isPending) return <PageLoader />;
  if (isError || !b) return <div className="container-page py-16"><EmptyState title="Booking not found">{errorMessage(error)}</EmptyState></div>;

  const cancel = async () => {
    setCancelling(true);
    setMsg(null);
    try {
      const res = await api.post<{ refundPaise: number; booking: BookingView }>(`/bookings/${b.id}/cancel`, {});
      qc.setQueryData(["booking", b.id], res.booking);
      void qc.invalidateQueries({ queryKey: ["bookings"] });
      setMsg({ kind: "success", text: res.refundPaise > 0 ? `Booking cancelled. A refund of ${formatPaise(res.refundPaise)} is on its way (usually 5–7 working days).` : "Booking cancelled." });
    } catch (err) {
      setMsg({ kind: "error", text: errorMessage(err) });
    } finally {
      setCancelling(false);
      setConfirming(false);
    }
  };

  const isNew = params.get("new") === "1" && b.status === "CONFIRMED";
  const emailEnabled = config.data?.emailEnabled ?? false;
  const refunded = b.refunds.reduce((s, r) => s + r.amountPaise, 0);
  const refundIfCancel = b.cancelRefundPct !== null ? Math.round((b.totalPaise * b.cancelRefundPct) / 100) : 0;

  return (
    <div className="container-page max-w-3xl py-10">
      {isNew && (
        <div className="mb-6 flex items-start gap-3 rounded-2xl bg-emerald-50 p-5 text-emerald-900">
          <CheckCircle2 className="h-7 w-7 shrink-0 text-emerald-600" aria-hidden="true" />
          <div>
            <h1 className="text-xl font-extrabold">You're booked!</h1>
            <p className="text-sm">
              {emailEnabled ? `We've emailed your confirmation to ${b.player.email}. ` : ""}Show the code below at the venue.
            </p>
          </div>
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm text-slate-500">Booking</p>
          <p className="text-2xl font-extrabold tracking-wider text-slate-900">{b.code}</p>
        </div>
        <StatusBadge status={b.status} />
      </div>

      {msg && (
        <div className="mt-4">
          <Alert kind={msg.kind}>{msg.text}</Alert>
        </div>
      )}

      <div className="mt-6 grid gap-6 md:grid-cols-[1fr_240px]">
        <div className="card p-5">
          <Link to={`/venues/${b.venue.slug}`} className="text-lg font-bold text-slate-900 hover:text-brand-800">
            {b.venue.name}
          </Link>
          <p className="mt-1 flex items-center gap-1 text-sm text-slate-500">
            <MapPin className="h-3.5 w-3.5" aria-hidden="true" /> {b.venue.addressLine}, {b.venue.city}
          </p>
          <div className="mt-4">
            <SlotList slots={b.slots} />
          </div>
          <dl className="mt-4 space-y-1.5 border-t border-slate-100 pt-4 text-sm">
            <div className="flex justify-between">
              <dt className="text-slate-600">Total</dt>
              <dd className="font-bold">{formatPaise(b.totalPaise)}</dd>
            </div>
            {b.payment && (
              <div className="flex justify-between">
                <dt className="text-slate-600">Payment</dt>
                <dd>
                  {b.payment.method ? `${METHOD_LABEL[b.payment.method] ?? b.payment.method} · ` : ""}
                  {PAYMENT_STATUS[b.payment.status] ?? b.payment.status.toLowerCase()}
                </dd>
              </div>
            )}
            {refunded > 0 && (
              <div className="flex justify-between text-emerald-700">
                <dt>Refunded</dt>
                <dd className="font-semibold">{formatPaise(refunded)}</dd>
              </div>
            )}
            <div className="flex justify-between">
              <dt className="text-slate-600">Booked on</dt>
              <dd>{formatDate(b.createdAt, { dateStyle: "medium", timeStyle: "short" })}</dd>
            </div>
            {b.cancelledAt && (
              <div className="flex justify-between">
                <dt className="text-slate-600">Cancelled</dt>
                <dd>{formatDate(b.cancelledAt, { dateStyle: "medium", timeStyle: "short" })}</dd>
              </div>
            )}
          </dl>
          <div className="mt-4 flex flex-wrap gap-2">
            {b.venue.latitude !== null && (
              <a className="btn-secondary text-sm" href={`https://www.google.com/maps/dir/?api=1&destination=${b.venue.latitude},${b.venue.longitude}`} target="_blank" rel="noopener noreferrer">
                <MapPin className="h-4 w-4" aria-hidden="true" /> Directions
              </a>
            )}
            {b.venue.phone && (
              <a className="btn-secondary text-sm" href={`tel:${b.venue.phone}`}>
                <Phone className="h-4 w-4" aria-hidden="true" /> Call venue
              </a>
            )}
          </div>
        </div>

        {(b.status === "CONFIRMED" || b.status === "COMPLETED") && (
          <div className="card h-fit p-5 text-center">
            <BookingQr code={b.code} />
            <p className="mt-2 text-xs text-slate-500">Show this at the front desk</p>
          </div>
        )}
      </div>

      {b.canReview && (
        <div className="mt-6">
          <ReviewForm bookingId={b.id} venueName={b.venue.name} />
        </div>
      )}

      {b.canCancel && b.status === "CONFIRMED" && (
        <div className="card mt-6 p-5">
          <h2 className="font-bold text-slate-900">Need to cancel?</h2>
          <p className="mt-1 text-sm text-slate-600">
            {b.cancelRefundPct === 100
              ? `You're within the free cancellation window, so you'll get a full refund of ${formatPaise(refundIfCancel)}.`
              : b.cancelRefundPct && b.cancelRefundPct > 0
                ? `The free cancellation window has passed. You'll get a ${b.cancelRefundPct}% refund (${formatPaise(refundIfCancel)}).`
                : "The free cancellation window has passed, so this booking is non-refundable."}
          </p>
          {confirming ? (
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" className="btn-danger" onClick={cancel} disabled={cancelling}>
                {cancelling && <Spinner className="h-4 w-4" />} Yes, cancel booking
              </button>
              <button type="button" className="btn-secondary" onClick={() => setConfirming(false)} disabled={cancelling}>
                Keep booking
              </button>
            </div>
          ) : (
            <button type="button" className="btn-secondary mt-4 text-red-600" onClick={() => setConfirming(true)}>
              Cancel booking
            </button>
          )}
        </div>
      )}
    </div>
  );
}
