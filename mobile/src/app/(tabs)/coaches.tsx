import { useInfiniteQuery } from "@tanstack/react-query";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, FlatList, Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { Chip, Empty, ErrorState, Loading, styles as ui, Tag } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { initials, rupees } from "@/lib/format";
import { useSports } from "@/lib/queries";
import { imageUrl } from "@/lib/config";
import { colors, radius } from "@/lib/theme";
import type { CoachCard } from "@/lib/types";

export default function CoachesScreen() {
  const [sport, setSport] = useState<string | null>(null);
  const sports = useSports();
  const q = useInfiniteQuery({
    queryKey: ["coaches", sport],
    initialPageParam: 1,
    queryFn: ({ pageParam }) => api.get<{ coaches: CoachCard[]; page: number; pages: number }>(`/coaches?page=${pageParam}${sport ? `&sport=${sport}` : ""}`),
    getNextPageParam: (last) => (last.page < last.pages ? last.page + 1 : undefined),
  });
  const list = q.data?.pages.flatMap((p) => p.coaches) ?? [];

  return (
    <FlatList
      data={list}
      keyExtractor={(c) => c.slug}
      contentContainerStyle={{ paddingBottom: 24, flexGrow: 1 }}
      ListHeaderComponent={
        <View style={{ paddingTop: 12 }}>
          <Text style={[ui.body, { paddingHorizontal: 16, marginBottom: 10 }]}>Learn a new sport or sharpen your game with a local coach.</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
            <Chip label="All sports" active={!sport} onPress={() => setSport(null)} />
            {(sports.data ?? []).map((s) => (
              <Chip key={s.slug} label={s.name} active={sport === s.slug} onPress={() => setSport(s.slug)} />
            ))}
          </ScrollView>
        </View>
      }
      renderItem={({ item: c }) => (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push({ pathname: "/coach/[slug]", params: { slug: c.slug } })}
          style={({ pressed }) => [{ marginHorizontal: 16, marginTop: 12, backgroundColor: colors.white, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line, padding: 14, flexDirection: "row", gap: 12 }, pressed && { opacity: 0.9 }]}
        >
          {c.photoUrl ? (
            <Image source={{ uri: imageUrl(c.photoUrl) }} accessibilityLabel={c.name} style={{ width: 56, height: 56, borderRadius: 28 }} />
          ) : (
            <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: colors.brandSoft, alignItems: "center", justifyContent: "center" }}>
              <Text style={{ fontWeight: "800", color: colors.brandMid, fontSize: 18 }}>{initials(c.name)}</Text>
            </View>
          )}
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={ui.h3}>{c.name}</Text>
            <Text style={ui.body} numberOfLines={2}>
              {c.headline}
            </Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 2 }}>
              {c.sports.map((s) => (
                <Tag key={s.slug} label={s.name} />
              ))}
            </View>
            <Text style={[ui.hint, { marginTop: 2 }]}>
              {c.city} · {c.experienceYears} yrs experience · <Text style={{ fontWeight: "700", color: colors.text }}>{rupees(c.hourlyRatePaise)}</Text> per hour
            </Text>
          </View>
        </Pressable>
      )}
      ListEmptyComponent={
        q.isPending ? (
          <Loading />
        ) : q.isError ? (
          <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />
        ) : (
          <Empty icon="school-outline" title="No coaches for this sport yet" body="Try another sport." />
        )
      }
      ListFooterComponent={q.isFetchingNextPage ? <ActivityIndicator style={{ margin: 20 }} color={colors.brandMid} /> : undefined}
      onEndReached={() => q.hasNextPage && !q.isFetchingNextPage && void q.fetchNextPage()}
      onEndReachedThreshold={0.5}
      refreshControl={<RefreshControl refreshing={q.isRefetching && !q.isFetchingNextPage} onRefresh={() => void q.refetch()} tintColor={colors.brandMid} />}
    />
  );
}
