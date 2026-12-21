import { Image } from "expo-image";
import { Text, View } from "react-native";
import { rupees, shortDate, timeRange } from "@/lib/format";
import { imageUrl } from "@/lib/config";
import { colors } from "@/lib/theme";
import type { BookingView } from "@/lib/types";
import { Card, styles as ui } from "./ui";

export function BookingSummary({ booking }: { booking: BookingView }) {
  const tz = booking.venue.timezone;
  return (
    <Card style={{ gap: 12 }}>
      <View style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
        {booking.venue.photo ? (
          <Image source={{ uri: imageUrl(booking.venue.photo.url) }} accessibilityLabel={booking.venue.photo.alt} style={{ width: 64, height: 64, borderRadius: 12 }} contentFit="cover" />
        ) : null}
        <View style={{ flex: 1 }}>
          <Text style={ui.h3}>{booking.venue.name}</Text>
          <Text style={ui.hint} numberOfLines={2}>
            {booking.venue.addressLine}, {booking.venue.city}
          </Text>
        </View>
      </View>
      <View style={{ borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 10, gap: 8 }}>
        {booking.slots.map((s) => (
          <View key={s.id} style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontWeight: "600", color: colors.text }}>
                {s.courtName} · {s.sport.name}
              </Text>
              <Text style={ui.hint}>
                {shortDate(s.start, tz)}, {timeRange(s.start, s.end, tz)}
              </Text>
            </View>
            <Text style={{ fontWeight: "600", color: colors.text }}>{rupees(s.pricePaise)}</Text>
          </View>
        ))}
      </View>
      <View style={{ borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 10, flexDirection: "row", justifyContent: "space-between" }}>
        <Text style={ui.h3}>Total</Text>
        <Text style={[ui.h3, { fontSize: 18 }]}>{rupees(booking.totalPaise)}</Text>
      </View>
    </Card>
  );
}
