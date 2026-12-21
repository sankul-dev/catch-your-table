import { useQueryClient } from "@tanstack/react-query";
import { Clock, Lock, MapPin, TriangleAlert } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { SlotList } from "@/components/BookingBits";
import { Alert, EmptyState, PageLoader, Spinner } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { useBooking, type BookingView } from "@/lib/bookings";
import { loadScript } from "@/lib/config";
import { formatPaise } from "@/lib/format";
import { useTitle } from "@/lib/useTitle";

type PayStart =
  | { payment: { mode: "razorpay"; keyId: string; orderId: string; amount: number; currency: "INR" }; prefill: Record<string, string | undefined>; description: string }
  | { payment: { mode: "simulated"; amount: number; currency: "INR" }; prefill: Record<string, string | undefined>; description: string };

interface RazorpayResponse {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void; on: (e: string, cb: (r: { error?: { description?: string } }) => void) => void };
  }
}

function useCountdown(until: string | null) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!until) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [until]);
  if (!until) return null;
  return Math.max(0, Math.floor((new Date(until).getTime() - now) / 1000));
}

export default function CheckoutPage() {
  useTitle("Checkout");
  const { id = "" } = useParams();
  const { data: booking, isPending, isError, error, refetch } = useBooking(id);
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [paying, setPaying] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);
  const [simulated, setSimulated] = useState(false);
  const secondsLeft = useCountdown(booking?.holdExpiresAt ?? null);

  if (isPending) return <PageLoader label="Loading your booking…" />;
  if (isError || !booking) return <div className="container-page py-16"><EmptyState title="Booking not found">{errorMessage(error)}</EmptyState></div>;
  if (booking.status === "CONFIRMED" || booking.status === "COMPLETED") return <Navigate to={`/bookings/${booking.id}?new=1`} replace />;

  const expired = booking.status === "EXPIRED" || booking.status === "CANCELLED" || secondsLeft === 0;

  const finish = (b: BookingView, result: string) => {
    qc.setQueryData(["booking", b.id], b);
    void qc.invalidateQueries({ queryKey: ["bookings"] });
    void qc.invalidateQueries({ queryKey: ["availability", b.venue.slug] });
    if (result === "confirmed") navigate(`/bookings/${b.id}?new=1`, { replace: true });
    else if (result === "refunded") setPayError("Sorry, the slot was taken before your payment finished. Your money is being refunded in full.");
  };

  const pay = async () => {
    setPaying(true);
    setPayError(null);
    try {
      const start = await api.post<PayStart>(`/bookings/${booking.id}/pay`);
      if (start.payment.mode === "simulated") {
        setSimulated(true);
        setPaying(false);
        return;
      }
      const { keyId, orderId, amount, currency } = start.payment;
      await loadScript("https://checkout.razorpay.com/v1/checkout.js");
      if (!window.Razorpay) throw new Error("Couldn't load the payment window. Check your connection and try again.");
      const rzp = new window.Razorpay({
        key: keyId,
        order_id: orderId,
        amount,
        currency,
        name: "Catch Your Table",
        description: start.description,
        prefill: start.prefill,
        theme: { color: "#1b6052" },
        modal: { ondismiss: () => setPaying(false) },
        handler: async (r: RazorpayResponse) => {
          try {
            const res = await api.post<{ result: string; booking: BookingView }>(`/bookings/${booking.id}/verify`, r);
            finish(res.booking, res.result);
          } catch (err) {
            setPayError(`${errorMessage(err)} If money was taken from your account, it will be confirmed or refunded automatically.`);
            void refetch();
          } finally {
            setPaying(false);
          }
        },
      });
      rzp.on("payment.failed", (r) => {
        setPayError(r.error?.description ?? "Payment failed. You haven't been charged. Please try again.");
        setPaying(false);
      });
      rzp.open();
    } catch (err) {
      setPayError(errorMessage(err));
      setPaying(false);
      void refetch();
    }
  };

  const simulate = async () => {
    setPaying(true);
    setPayError(null);
    try {
      const res = await api.post<{ result: string; booking: BookingView }>(`/bookings/${booking.id}/simulate-payment`);
      finish(res.booking, res.result);
    } catch (err) {
      setPayError(errorMessage(err));
    } finally {
      setPaying(false);
    }
  };

  const cancel = async () => {
    try {
      await api.post(`/bookings/${booking.id}/cancel`, {});
    } finally {
      navigate(`/venues/${booking.venue.slug}`);
    }
  };

  const mm = secondsLeft !== null ? Math.floor(secondsLeft / 60) : 0;
  const ss = secondsLeft !== null ? String(secondsLeft % 60).padStart(2, "0") : "00";

  return (
    <div className="container-page max-w-3xl py-10">
      <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">Review and pay</h1>
      {!expired && secondsLeft !== null && (
        <p className={`mt-2 flex items-center gap-2 text-sm font-medium ${secondsLeft < 120 ? "text-red-600" : "text-slate-600"}`} role="timer" aria-live="polite">
          <Clock className="h-4 w-4" aria-hidden="true" /> Slots held for you for {mm}:{ss}
        </p>
      )}

      <div className="mt-6 grid gap-6 md:grid-cols-[1fr_300px]">
        <div className="card p-5">
          <h2 className="font-bold text-slate-900">{booking.venue.name}</h2>
          <p className="mt-1 flex items-center gap-1 text-sm text-slate-500">
            <MapPin className="h-3.5 w-3.5" aria-hidden="true" /> {booking.venue.addressLine}, {booking.venue.city}
          </p>
          <div className="mt-4">
            <SlotList slots={booking.slots} />
          </div>
          <p className="mt-4 rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
            {booking.venue.freeCancellationHours > 0
              ? `Free cancellation up to ${booking.venue.freeCancellationHours} hours before your first slot. ${booking.venue.lateCancelRefundPct > 0 ? `After that, ${booking.venue.lateCancelRefundPct}% refund.` : "After that, no refund."}`
              : "Free cancellation until your slot starts."}{" "}
            <Link to="/refund-policy" className="underline">
              Full policy
            </Link>
          </p>
        </div>

        <div className="card h-fit p-5">
          <div className="space-y-1.5 text-sm">
            {booking.slots.map((s) => (
              <div key={s.id} className="flex justify-between text-slate-600">
                <span>{s.courtName}</span>
                <span>{formatPaise(s.pricePaise)}</span>
              </div>
            ))}
          </div>
          <div className="mt-3 flex items-center justify-between border-t border-slate-200 pt-3">
            <span className="font-semibold">Total</span>
            <span className="text-2xl font-extrabold">{formatPaise(booking.totalPaise)}</span>
          </div>
          {payError && (
            <div className="mt-3">
              <Alert>{payError}</Alert>
            </div>
          )}
          {expired ? (
            <div className="mt-4 space-y-3">
              <Alert>Your hold has expired, so these slots were released. Please pick them again.</Alert>
              <Link to={`/venues/${booking.venue.slug}`} className="btn-primary w-full">
                Choose slots again
              </Link>
            </div>
          ) : simulated ? (
            <div className="mt-4 space-y-3">
              <div className="flex gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                <TriangleAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Demo mode: online payments aren't connected yet, so no real money moves. Use the button below to complete a test payment.</span>
              </div>
              <button type="button" className="btn-primary w-full py-3" onClick={simulate} disabled={paying}>
                {paying && <Spinner className="h-4 w-4" />} Complete test payment
              </button>
            </div>
          ) : (
            <button type="button" className="btn-primary mt-4 w-full py-3" onClick={pay} disabled={paying}>
              {paying ? <Spinner className="h-4 w-4" /> : <Lock className="h-4 w-4" aria-hidden="true" />} Pay {formatPaise(booking.totalPaise)}
            </button>
          )}
          {!expired && (
            <button type="button" className="btn-ghost mt-2 w-full text-sm" onClick={cancel} disabled={paying}>
              Cancel and release slots
            </button>
          )}
          <p className="mt-3 text-center text-xs text-slate-500">Secure payment by Razorpay: UPI, cards, netbanking and wallets.</p>
        </div>
      </div>
    </div>
  );
}
