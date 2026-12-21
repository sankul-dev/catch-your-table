import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Linking, ScrollView, Text, View } from "react-native";
import { BookingSummary } from "@/components/BookingSummary";
import { Button, ErrorState, Loading, Notice, styles as ui } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { SITE_URL } from "@/lib/config";
import { colors } from "@/lib/theme";
import type { BookingView } from "@/lib/types";

type PayStart = { payment: { mode: "simulated" | "razorpay"; amount: number } };

export default function CheckoutScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["booking", id], queryFn: () => api.get<{ booking: BookingView }>(`/bookings/${id}`), select: (d) => d.booking });
  const [now, setNow] = useState(() => Date.now());
  const [paying, setPaying] = useState(false);
  const [mode, setMode] = useState<"simulated" | "razorpay" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const justPaid = useRef(false);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  // Opened for a booking that is already paid (for example from a notification): show the booking instead.
  const alreadyPaid = q.data?.status === "CONFIRMED";
  useEffect(() => {
    if (alreadyPaid && !justPaid.current) router.replace({ pathname: "/booking/[id]", params: { id } });
  }, [alreadyPaid, id]);

  if (q.isPending) return <Loading />;
  if (q.isError) return <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />;
  const b = q.data;
  if (b.status === "CONFIRMED") return <Loading />;
  const secondsLeft = b.holdExpiresAt ? Math.max(0, Math.floor((new Date(b.holdExpiresAt).getTime() - now) / 1000)) : null;
  const expired = b.status !== "PENDING_PAYMENT" || secondsLeft === 0;

  const done = (booking: BookingView, result: string) => {
    if (result === "confirmed") justPaid.current = true;
    qc.setQueryData(["booking", booking.id], { booking });
    void qc.invalidateQueries({ queryKey: ["bookings"] });
    void qc.invalidateQueries({ queryKey: ["availability", booking.venue.slug] });
    if (result === "confirmed") router.replace({ pathname: "/booking/[id]", params: { id: booking.id, fresh: "1" } });
    else if (result === "refunded") setError("Sorry, the slot was taken before your payment finished. Your money is being refunded in full.");
    else setError("This booking can't be paid for any more. Please pick your slots again.");
  };

  const start = async () => {
    setPaying(true);
    setError(null);
    try {
      const res = await api.post<PayStart>(`/bookings/${b.id}/pay`);
      setMode(res.payment.mode);
    } catch (err) {
      setError(errorMessage(err));
      void q.refetch();
    } finally {
      setPaying(false);
    }
  };

  const simulate = async () => {
    setPaying(true);
    setError(null);
    try {
      const res = await api.post<{ result: string; booking: BookingView }>(`/bookings/${b.id}/simulate-payment`);
      done(res.booking, res.result);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setPaying(false);
    }
  };

  const giveUp = async () => {
    await api.post(`/bookings/${b.id}/cancel`, {}).catch(() => undefined);
    void qc.invalidateQueries({ queryKey: ["availability", b.venue.slug] });
    router.back();
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }}>
      {expired ? (
        <Notice tone="error">Your hold on these slots has ended. Go back and pick them again.</Notice>
      ) : secondsLeft !== null ? (
        <Notice tone="warn">
          We're holding these slots for you for {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, "0")} more.
        </Notice>
      ) : null}
      <BookingSummary booking={b} />
      {error ? <Notice tone="error">{error}</Notice> : null}
      {expired ? (
        <Button title="Back to the venue" variant="secondary" onPress={() => router.back()} />
      ) : mode === "simulated" ? (
        <View style={[ui.card, { gap: 10 }]}>
          <Text style={ui.h3}>Test payment</Text>
          <Text style={ui.body}>Online payments aren't switched on yet, so no money is taken. Tap below to confirm the booking with a test payment.</Text>
          <Button title={`Pay ${"₹"}${(b.totalPaise / 100).toLocaleString("en-IN")} (test)`} onPress={() => void simulate()} loading={paying} />
        </View>
      ) : mode === "razorpay" ? (
        <View style={[ui.card, { gap: 10 }]}>
          <Text style={ui.h3}>Pay on the website</Text>
          <Text style={ui.body}>Card and UPI payments in the app are coming soon. Sign in on the website to finish paying for this booking.</Text>
          <Button title="Open the website" icon="open-outline" onPress={() => void Linking.openURL(`${SITE_URL}/checkout/${b.id}`)} />
        </View>
      ) : (
        <Button title="Continue to payment" icon="lock-closed-outline" onPress={() => void start()} loading={paying} />
      )}
      {!expired ? (
        <Button title="Cancel and release these slots" variant="ghost" onPress={() => void giveUp()} />
      ) : null}
      <Text style={[ui.hint, { textAlign: "center", color: colors.muted }]}>Booking code {b.code}</Text>
    </ScrollView>
  );
}
