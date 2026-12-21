import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Alert, Linking, ScrollView, Text, View } from "react-native";
import QRCode from "react-native-qrcode-svg";
import { BookingSummary } from "@/components/BookingSummary";
import { StatusTag } from "@/components/StatusTag";
import { Button, Card, ErrorState, Loading, Notice, styles as ui } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { rupees } from "@/lib/format";
import { colors } from "@/lib/theme";
import type { BookingView } from "@/lib/types";

export default function BookingScreen() {
  const { id, fresh } = useLocalSearchParams<{ id: string; fresh?: string }>();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["booking", id], queryFn: () => api.get<{ booking: BookingView }>(`/bookings/${id}`), select: (d) => d.booking });
  const [cancelling, setCancelling] = useState(false);
  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  if (q.isPending) return <Loading />;
  if (q.isError) return <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />;
  const b = q.data;
  const refunded = b.refunds.reduce((s, r) => s + r.amountPaise, 0);

  const doCancel = async () => {
    setCancelling(true);
    setMessage(null);
    try {
      const res = await api.post<{ booking: BookingView; refundPaise?: number }>(`/bookings/${b.id}/cancel`, {});
      qc.setQueryData(["booking", b.id], { booking: res.booking });
      void qc.invalidateQueries({ queryKey: ["bookings"] });
      void qc.invalidateQueries({ queryKey: ["availability", b.venue.slug] });
      setMessage({ tone: "success", text: "Your booking is cancelled." });
    } catch (err) {
      setMessage({ tone: "error", text: errorMessage(err) });
    } finally {
      setCancelling(false);
    }
  };

  const confirmCancel = () => {
    const pct = b.cancelRefundPct ?? 0;
    const refund = Math.round((b.totalPaise * pct) / 100);
    const body =
      b.status === "PENDING_PAYMENT"
        ? "Your held slots will be released."
        : pct > 0
          ? `You'll get ${rupees(refund)} back (${pct}%) to your original payment method.`
          : "This booking is inside the no-refund window, so you won't get money back.";
    Alert.alert("Cancel this booking?", body, [
      { text: "Keep booking", style: "cancel" },
      { text: "Cancel booking", style: "destructive", onPress: () => void doCancel() },
    ]);
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }}>
      {fresh === "1" && b.status === "CONFIRMED" ? <Notice tone="success">You're booked! Show this code at the venue.</Notice> : null}
      {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
      <Card style={{ alignItems: "center", gap: 10 }}>
        <StatusTag status={b.status} />
        {b.status === "CONFIRMED" || b.status === "COMPLETED" ? (
          <View accessible accessibilityLabel={`Booking QR code for ${b.code}`} style={{ padding: 10, backgroundColor: colors.white }}>
            <QRCode value={b.code} size={170} color={colors.brandDark} />
          </View>
        ) : null}
        <Text style={ui.hint}>Booking code</Text>
        <Text selectable style={{ fontSize: 26, fontWeight: "800", letterSpacing: 2, color: colors.text }}>
          {b.code}
        </Text>
      </Card>
      <BookingSummary booking={b} />
      {b.payment ? (
        <Card style={{ gap: 4 }}>
          <Text style={ui.h3}>Payment</Text>
          <Text style={ui.body}>
            {rupees(b.payment.amountPaise)} · {b.payment.method === "simulated" || !b.payment.method ? "Test payment" : b.payment.method.toUpperCase()}
          </Text>
          {refunded > 0 ? <Text style={[ui.body, { color: colors.success }]}>Refund: {rupees(refunded)}</Text> : null}
        </Card>
      ) : null}
      {b.status === "PENDING_PAYMENT" ? (
        <Button title="Finish payment" onPress={() => router.push({ pathname: "/checkout/[id]", params: { id: b.id } })} />
      ) : null}
      <Button
        title="Get directions"
        variant="secondary"
        icon="navigate-outline"
        onPress={() => void Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${b.venue.name}, ${b.venue.addressLine}, ${b.venue.city}`)}`)}
      />
      {b.venue.phone ? <Button title={`Call ${b.venue.name}`} variant="secondary" icon="call-outline" onPress={() => void Linking.openURL(`tel:${b.venue.phone}`)} /> : null}
      {b.canCancel ? <Button title="Cancel booking" variant="danger" onPress={confirmCancel} loading={cancelling} /> : null}
    </ScrollView>
  );
}
