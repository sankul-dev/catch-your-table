import { Ionicons } from "@expo/vector-icons";
import { useInfiniteQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, FlatList, Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { Chip, Empty, ErrorState, Loading, styles as ui, Tag } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { rupees, shortDate, SKILL_LABEL, timeRange } from "@/lib/format";
import { useCities, useSports } from "@/lib/queries";
import { colors, radius } from "@/lib/theme";
import type { GameCard } from "@/lib/types";

export default function GamesScreen() {
  const [city, setCity] = useState<string | null>(null);
  const [sport, setSport] = useState<string | null>(null);
  const cities = useCities();
  const sports = useSports();
  const q = useInfiniteQuery({
    queryKey: ["games", city, sport],
    initialPageParam: 1,
    queryFn: ({ pageParam }) => {
      const p = new URLSearchParams({ page: String(pageParam) });
      if (city) p.set("city", city);
      if (sport) p.set("sport", sport);
      return api.get<{ games: GameCard[]; page: number; pages: number }>(`/games?${p.toString()}`);
    },
    getNextPageParam: (last) => (last.page < last.pages ? last.page + 1 : undefined),
  });
  const list = q.data?.pages.flatMap((p) => p.games) ?? [];

  return (
    <FlatList
      data={list}
      keyExtractor={(g) => g.id}
      contentContainerStyle={{ paddingBottom: 24, flexGrow: 1 }}
      ListHeaderComponent={
        <View style={{ paddingTop: 12, paddingBottom: 4 }}>
          <Text style={[ui.body, { paddingHorizontal: 16, marginBottom: 10 }]}>Short of players? Join a game near you.</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
            <Chip label="All cities" active={!city} onPress={() => setCity(null)} />
            {(cities.data ?? []).map((c) => (
              <Chip key={c.name} label={c.name} active={city === c.name} onPress={() => setCity(c.name)} />
            ))}
          </ScrollView>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingTop: 10 }}>
            <Chip label="All sports" active={!sport} onPress={() => setSport(null)} />
            {(sports.data ?? []).map((s) => (
              <Chip key={s.slug} label={s.name} active={sport === s.slug} onPress={() => setSport(s.slug)} />
            ))}
          </ScrollView>
        </View>
      }
      renderItem={({ item: g }) => <GameRow game={g} />}
      ListEmptyComponent={
        q.isPending ? (
          <Loading />
        ) : q.isError ? (
          <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />
        ) : (
          <Empty icon="people-outline" title="No open games right now" body="Check back soon, or host one from the website." />
        )
      }
      ListFooterComponent={q.isFetchingNextPage ? <ActivityIndicator style={{ margin: 20 }} color={colors.brandMid} /> : undefined}
      onEndReached={() => q.hasNextPage && !q.isFetchingNextPage && void q.fetchNextPage()}
      onEndReachedThreshold={0.5}
      refreshControl={<RefreshControl refreshing={q.isRefetching && !q.isFetchingNextPage} onRefresh={() => void q.refetch()} tintColor={colors.brandMid} />}
    />
  );
}

function GameRow({ game: g }: { game: GameCard }) {
  const spots = g.maxPlayers - g.playerCount;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push({ pathname: "/game/[id]", params: { id: g.id } })}
      style={({ pressed }) => [{ marginHorizontal: 16, marginTop: 12, backgroundColor: colors.white, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line, padding: 14, gap: 6 }, pressed && { opacity: 0.9 }]}
    >
      <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>
        <Tag label={g.sport.name} />
        <Tag label={SKILL_LABEL[g.skillLevel]} tone="muted" />
        {g.status === "FULL" ? <Tag label="Full" tone="danger" /> : <Tag label={`${spots} ${spots === 1 ? "spot" : "spots"} left`} tone="amber" />}
      </View>
      <Text style={ui.h3}>{g.title}</Text>
      <View style={{ flexDirection: "row", gap: 6, alignItems: "center" }}>
        <Ionicons name="time-outline" size={15} color={colors.muted} />
        <Text style={ui.body}>
          {shortDate(g.startsAt)}, {timeRange(g.startsAt, g.endsAt)}
        </Text>
      </View>
      <View style={{ flexDirection: "row", gap: 6, alignItems: "center" }}>
        <Ionicons name="location-outline" size={15} color={colors.muted} />
        <Text style={[ui.hint, { flex: 1 }]} numberOfLines={1}>
          {g.venue?.name ?? g.place}, {g.city}
        </Text>
      </View>
      <Text style={ui.hint}>
        Hosted by {g.hostName} · {g.feePaise > 0 ? `${rupees(g.feePaise)} per player` : "Free to join"}
      </Text>
    </Pressable>
  );
}
