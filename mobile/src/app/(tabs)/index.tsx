import { Ionicons } from "@expo/vector-icons";
import { useInfiniteQuery } from "@tanstack/react-query";
import { Image } from "expo-image";
import { useEffect, useState } from "react";
import { ActivityIndicator, FlatList, RefreshControl, ScrollView, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { VenueCardView } from "@/components/VenueCardView";
import { Chip, Empty, ErrorState, Loading, styles as ui } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { useCities, useSports } from "@/lib/queries";
import { colors } from "@/lib/theme";
import type { VenueSearchResult } from "@/lib/types";

function useDebounced<T>(value: T, ms: number) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export default function VenuesScreen() {
  const insets = useSafeAreaInsets();
  const [city, setCity] = useState<string | null>(null);
  const [sport, setSport] = useState<string | null>(null);
  const [text, setText] = useState("");
  const q = useDebounced(text.trim(), 350);
  const cities = useCities();
  const sports = useSports();

  const venues = useInfiniteQuery({
    queryKey: ["venues", city, sport, q],
    initialPageParam: 1,
    queryFn: ({ pageParam }) => {
      const p = new URLSearchParams({ page: String(pageParam), pageSize: "10" });
      if (city) p.set("city", city);
      if (sport) p.set("sport", sport);
      if (q) p.set("q", q);
      return api.get<VenueSearchResult>(`/venues?${p.toString()}`);
    },
    getNextPageParam: (last) => (last.page < last.pages ? last.page + 1 : undefined),
  });

  const list = venues.data?.pages.flatMap((p) => p.venues) ?? [];
  const total = venues.data?.pages[0]?.total ?? 0;

  const header = (
    <View>
      <View style={{ backgroundColor: colors.brand, paddingTop: insets.top + 16, paddingHorizontal: 20, paddingBottom: 22, borderBottomLeftRadius: 24, borderBottomRightRadius: 24 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <Image source={require("../../../assets/logo-96.png")} style={{ width: 44, height: 44 }} accessibilityIgnoresInvertColors />
          <Text style={{ color: colors.white, fontSize: 18, fontWeight: "800" }}>
            Catch<Text style={{ color: colors.amberSoft }}>Your</Text>Table
          </Text>
        </View>
        <Text style={{ color: colors.white, fontSize: 26, fontWeight: "800", marginTop: 16, letterSpacing: -0.5 }}>
          Your next game is <Text style={{ color: colors.amberSoft }}>one tap</Text> away.
        </Text>
        <View style={{ flexDirection: "row", alignItems: "center", backgroundColor: colors.white, borderRadius: 14, paddingHorizontal: 12, marginTop: 16 }}>
          <Ionicons name="search" size={18} color={colors.muted} />
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder="Search by venue or area"
            placeholderTextColor="#94a3b8"
            accessibilityLabel="Search by venue or area"
            returnKeyType="search"
            style={{ flex: 1, minHeight: 48, paddingHorizontal: 8, fontSize: 15, color: colors.text }}
          />
          {text ? <Ionicons name="close-circle" size={18} color="#94a3b8" onPress={() => setText("")} accessibilityLabel="Clear search" /> : null}
        </View>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingTop: 16 }}>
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
      {venues.data ? (
        <Text style={[ui.h3, { paddingHorizontal: 16, paddingTop: 18, paddingBottom: 4 }]}>
          {total} {total === 1 ? "venue" : "venues"}
        </Text>
      ) : null}
    </View>
  );

  return (
    <FlatList
      data={list}
      keyExtractor={(v) => v.id}
      ListHeaderComponent={header}
      renderItem={({ item }) => (
        <View style={{ paddingHorizontal: 16, paddingTop: 12 }}>
          <VenueCardView venue={item} />
        </View>
      )}
      ListEmptyComponent={
        venues.isPending ? (
          <View style={{ height: 300 }}>
            <Loading label="Finding venues…" />
          </View>
        ) : venues.isError ? (
          <View style={{ height: 300 }}>
            <ErrorState message={errorMessage(venues.error)} onRetry={() => void venues.refetch()} />
          </View>
        ) : (
          <View style={{ height: 300 }}>
            <Empty icon="search-outline" title="No venues match" body="Try another city or sport, or clear your search." />
          </View>
        )
      }
      ListFooterComponent={venues.isFetchingNextPage ? <ActivityIndicator style={{ margin: 20 }} color={colors.brandMid} /> : <View style={{ height: 24 }} />}
      onEndReached={() => venues.hasNextPage && !venues.isFetchingNextPage && void venues.fetchNextPage()}
      onEndReachedThreshold={0.5}
      refreshControl={<RefreshControl refreshing={venues.isRefetching && !venues.isFetchingNextPage} onRefresh={() => void venues.refetch()} tintColor={colors.brandMid} />}
      keyboardShouldPersistTaps="handled"
      style={{ backgroundColor: colors.sand }}
    />
  );
}
