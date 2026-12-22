import { Ionicons } from "@expo/vector-icons";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, FlatList, RefreshControl, ScrollView, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { PlaceCardView } from "@/components/PlaceCardView";
import { VenueCardView } from "@/components/VenueCardView";
import { Chip, Empty, ErrorState, Loading, styles as ui } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { orSaved, savedVenues, useAfterOpening, usePlaceCities, usePlaces } from "@/lib/offline";
import { filterPlaces, searchSavedVenues, type Place } from "@/lib/places";
import { useCities, useSports } from "@/lib/queries";
import { colors } from "@/lib/theme";
import type { VenueCard, VenueSearchResult } from "@/lib/types";

type Row = { key: string; venue: VenueCard } | { key: string; heading: string } | { key: string; place: Place; city: string };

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
  const qc = useQueryClient();
  const cities = useCities();
  const sports = useSports();

  const searchFor = (page: number) => {
    const p = new URLSearchParams({ page: String(page), pageSize: "10" });
    if (city) p.set("city", city);
    if (sport) p.set("sport", sport);
    if (q) p.set("q", q);
    return p;
  };
  const venues = useInfiniteQuery({
    queryKey: ["venues", city, sport, q],
    initialPageParam: 1,
    // Shows the copy on this phone at once. The live list replaces it when the server answers.
    placeholderData: () => {
      const first = searchSavedVenues(savedVenues(qc), searchFor(1));
      return first.total ? { pages: [first], pageParams: [1] } : undefined;
    },
    queryFn: ({ pageParam }) => {
      const p = searchFor(pageParam);
      return orSaved(qc, api.get<VenueSearchResult>(`/venues?${p.toString()}`), (saved) => searchSavedVenues(saved, p));
    },
    getNextPageParam: (last) => (last.page < last.pages ? last.page + 1 : undefined),
  });

  const { data: placeCities } = usePlaceCities();
  const cityNames = useMemo(() => Array.from(new Set([...placeCities.map((c) => c.name), ...(cities.data ?? []).map((c) => c.name)])).sort(), [placeCities, cities.data]);
  const opened = useAfterOpening(300);
  const wanted = useMemo(() => (opened ? placeCities.filter((c) => !city || c.name === city).map((c) => c.slug) : []), [opened, placeCities, city]);
  const places = usePlaces(wanted);
  const placeRows = useMemo(() => {
    const cityOf = new Map<Place, string>();
    for (const c of places.cities) for (const p of c.listings) cityOf.set(p, c.slug);
    return filterPlaces([...cityOf.keys()], { sport, q }).map((place): Row => ({ key: place.id, place, city: cityOf.get(place)! }));
  }, [places.cities, sport, q]);

  // Bookable venues come first; other places follow once all of those are loaded.
  const list = useMemo((): Row[] => {
    const rows: Row[] = (venues.data?.pages.flatMap((p) => p.venues) ?? []).map((venue) => ({ key: venue.id, venue }));
    if (venues.isPending || venues.hasNextPage || !placeRows.length) return rows;
    return [...rows, { key: "places-heading", heading: `${placeRows.length} more ${placeRows.length === 1 ? "place" : "places"} to play` }, ...placeRows];
  }, [venues.data, venues.isPending, venues.hasNextPage, placeRows]);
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
        {cityNames.map((name) => (
          <Chip key={name} label={name} active={city === name} onPress={() => setCity(name)} />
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
          {total === 0 ? "No venues to book here yet" : `${total} ${total === 1 ? "venue" : "venues"} to book`}
        </Text>
      ) : null}
    </View>
  );

  return (
    <FlatList
      data={list}
      keyExtractor={(row) => row.key}
      ListHeaderComponent={header}
      renderItem={({ item }) => (
        <View style={{ paddingHorizontal: 16, paddingTop: 12 }}>
          {"venue" in item ? (
            <VenueCardView venue={item.venue} />
          ) : "place" in item ? (
            <PlaceCardView place={item.place} city={item.city} />
          ) : (
            <View style={{ paddingTop: 16 }}>
              <Text style={ui.h3} accessibilityRole="header">
                {item.heading}
              </Text>
              <Text style={ui.hint}>Real venues that don't take bookings here yet. Call them or get directions.</Text>
            </View>
          )}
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
      refreshControl={<RefreshControl refreshing={venues.isRefetching && !venues.isPlaceholderData && !venues.isFetchingNextPage} onRefresh={() => {
            void venues.refetch();
            places.refetch();
          }} tintColor={colors.brandMid} />}
      keyboardShouldPersistTaps="handled"
      style={{ backgroundColor: colors.sand }}
    />
  );
}
