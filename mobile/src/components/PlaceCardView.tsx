import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { Linking, Pressable, Text, View } from "react-native";
import { useSports } from "@/lib/queries";
import type { Place } from "@/lib/places";
import { colors, radius } from "@/lib/theme";
import { styles as ui, Tag } from "./ui";

export const placeAddress = (p: Place) => [p.address, p.area, p.pincode].filter(Boolean).join(", ");

export function PlaceTags({ place }: { place: Place }) {
  const { data: sports } = useSports();
  const names = place.sports.map((s) => sports.find((x) => x.slug === s)?.name ?? s);
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
      {(names.length ? names : ["Sports venue"]).map((n) => (
        <Tag key={n} label={n} />
      ))}
      {place.kind === "academy" ? <Tag label="Academy" tone="muted" /> : null}
    </View>
  );
}

export function PlaceCardView({ place, city }: { place: Place; city: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${place.name}, ${place.area}. Not bookable here yet`}
      onPress={() => router.push({ pathname: "/place/[city]/[slug]", params: { city, slug: place.slug } })}
      style={({ pressed }) => [{ backgroundColor: colors.white, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line, padding: 14, gap: 8 }, pressed && { opacity: 0.9 }]}
    >
      <Text style={ui.h3}>{place.name}</Text>
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 4 }}>
        <Ionicons name="location-outline" size={14} color={colors.muted} style={{ marginTop: 2 }} />
        <Text style={[ui.hint, { flex: 1 }]} numberOfLines={2}>
          {placeAddress(place)}
        </Text>
      </View>
      <PlaceTags place={place} />
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <Text style={ui.hint}>Not bookable here yet</Text>
        {place.phone ? (
          <Pressable onPress={() => void Linking.openURL(`tel:${place.phone}`)} accessibilityRole="link" accessibilityLabel={`Call ${place.name}`} hitSlop={12} style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <Ionicons name="call-outline" size={15} color={colors.brandMid} />
            <Text style={{ color: colors.brandMid, fontWeight: "700" }}>Call</Text>
          </Pressable>
        ) : null}
      </View>
    </Pressable>
  );
}
