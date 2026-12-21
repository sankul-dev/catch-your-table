import { useQuery } from "@tanstack/react-query";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useState } from "react";
import { FlatList, Pressable, RefreshControl, Text, View } from "react-native";
import { StatusTag } from "@/components/StatusTag";
import { Button, Chip, Empty, ErrorState, Loading, SignInPrompt, styles as ui } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { rupees, shortDate, timeRange } from "@/lib/format";
import { imageUrl } from "@/lib/config";
import { colors, radius } from "@/lib/theme";
import type { BookingView } from "@/lib/types";

export default function BookingsScreen() {
  const { user, ready } = useAuth();
  const [scope, setScope] = useState<"upcoming" | "past">("upcoming");
  const q = useQuery({
    queryKey: ["bookings", scope],
    enabled: Boolean(user),
    queryFn: () => api.get<{ bookings: BookingView[] }>(`/bookings?scope=${scope}`),
    select: (d) => d.bookings,
  });

  if (!ready) return <Loading />;
  if (!user) return <SignInPrompt title="Your bookings live here" body="Sign in to see your upcoming games and booking codes." />;

  return (
    <FlatList
      data={q.data ?? []}
      keyExtractor={(b) => b.id}
      contentContainerStyle={{ padding: 16, gap: 12, flexGrow: 1 }}
      ListHeaderComponent={
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Chip label="Upcoming" active={scope === "upcoming"} onPress={() => setScope("upcoming")} />
          <Chip label="Past" active={scope === "past"} onPress={() => setScope("past")} />
        </View>
      }
      renderItem={({ item: b }) => {
        const first = b.slots[0];
        const last = b.slots[b.slots.length - 1];
        return (
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push({ pathname: b.status === "PENDING_PAYMENT" ? "/checkout/[id]" : "/booking/[id]", params: { id: b.id } })}
            style={({ pressed }) => [{ backgroundColor: colors.white, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line, padding: 12, flexDirection: "row", gap: 12 }, pressed && { opacity: 0.9 }]}
          >
            {b.venue.photo ? <Image source={{ uri: imageUrl(b.venue.photo.url) }} accessibilityLabel={b.venue.photo.alt} style={{ width: 72, height: 72, borderRadius: 12 }} contentFit="cover" /> : null}
            <View style={{ flex: 1, gap: 3 }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 6 }}>
                <Text style={[ui.h3, { flex: 1, fontSize: 16 }]} numberOfLines={1}>
                  {b.venue.name}
                </Text>
                <StatusTag status={b.status} />
              </View>
              {first && last ? (
                <Text style={ui.body}>
                  {shortDate(first.start, b.venue.timezone)}, {timeRange(first.start, last.end, b.venue.timezone)}
                </Text>
              ) : null}
              <Text style={ui.hint}>
                {b.slots.map((s) => s.courtName).filter((n, i, a) => a.indexOf(n) === i).join(", ")} · {rupees(b.totalPaise)} · {b.code}
              </Text>
            </View>
          </Pressable>
        );
      }}
      ListEmptyComponent={
        q.isPending ? (
          <Loading />
        ) : q.isError ? (
          <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />
        ) : (
          <Empty
            icon="calendar-outline"
            title={scope === "upcoming" ? "No upcoming bookings" : "No past bookings yet"}
            body={scope === "upcoming" ? "Find a court and book your next game." : "Bookings you've played or cancelled show up here."}
            action={scope === "upcoming" ? <Button title="Find a venue" onPress={() => router.navigate("/")} /> : undefined}
          />
        )
      }
      refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => void q.refetch()} tintColor={colors.brandMid} />}
    />
  );
}
