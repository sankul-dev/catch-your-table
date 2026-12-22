import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { router } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { rupees } from "@/lib/format";
import { imageUrl } from "@/lib/config";
import { colors, radius } from "@/lib/theme";
import type { VenueCard } from "@/lib/types";
import { styles as ui, Tag } from "./ui";

export function VenueCardView({ venue }: { venue: VenueCard }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${venue.name}, ${venue.city}`}
      onPress={() => router.push({ pathname: "/venue/[slug]", params: { slug: venue.slug } })}
      style={({ pressed }) => [{ backgroundColor: colors.white, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line, overflow: "hidden" }, pressed && { opacity: 0.9 }]}
    >
      <View>
        {venue.photo ? (
          <Image source={{ uri: imageUrl(venue.photo.url) }} accessibilityLabel={venue.photo.alt} style={{ width: "100%", aspectRatio: 16 / 9, backgroundColor: colors.brandSoft }} contentFit="cover" transition={150} />
        ) : (
          <View style={{ width: "100%", aspectRatio: 16 / 9, backgroundColor: colors.brandSoft }} />
        )}
        {venue.isSample ? (
          <View style={{ position: "absolute", left: 10, top: 10, backgroundColor: "rgba(15,23,42,0.8)", borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 }}>
            <Text style={{ color: colors.white, fontSize: 12, fontWeight: "700" }}>Sample</Text>
          </View>
        ) : null}
        {venue.minPricePaise != null ? (
          <View style={{ position: "absolute", right: 10, bottom: 10, backgroundColor: "rgba(255,255,255,0.95)", borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4 }}>
            <Text style={{ fontWeight: "800", color: colors.text }}>
              {rupees(venue.minPricePaise)} <Text style={{ fontWeight: "400", color: colors.muted }}>onwards</Text>
            </Text>
          </View>
        ) : null}
      </View>
      <View style={{ padding: 14, gap: 6 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
          <Text style={[ui.h3, { flex: 1 }]} numberOfLines={1}>
            {venue.name}
          </Text>
          {venue.ratingCount > 0 ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
              <Ionicons name="star" size={14} color={colors.amber} />
              <Text style={{ fontWeight: "700", color: colors.text }}>{venue.ratingAvg.toFixed(1)}</Text>
              <Text style={ui.hint}>({venue.ratingCount})</Text>
            </View>
          ) : (
            <Text style={ui.hint}>New</Text>
          )}
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
          <Ionicons name="location-outline" size={14} color={colors.muted} />
          <Text style={[ui.hint, { flex: 1 }]} numberOfLines={1}>
            {venue.addressLine}, {venue.city}
          </Text>
        </View>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 2 }}>
          {venue.sports.map((s) => (
            <Tag key={s.slug} label={s.name} />
          ))}
        </View>
      </View>
    </Pressable>
  );
}
