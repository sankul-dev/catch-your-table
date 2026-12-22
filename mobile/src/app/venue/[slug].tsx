import { Ionicons } from "@expo/vector-icons";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { Dimensions, Linking, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button, Chip, ErrorState, Loading, Notice, styles as ui, Tag } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { addDays, dayChip, rupees, time } from "@/lib/format";
import { imageUrl } from "@/lib/config";
import { orSaved, useOnline } from "@/lib/offline";
import { colors, radius } from "@/lib/theme";
import type { CourtAvailability, VenueDetail } from "@/lib/types";

const MAX_SLOTS = 8;
const DAYS_SHOWN = 14;

export default function VenueScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const { user } = useAuth();
  const online = useOnline();
  const venue = useQuery({ queryKey: ["venue", slug], queryFn: () => orSaved(qc, api.get<{ venue: VenueDetail }>(`/venues/${slug}`), (saved) => { const found = saved.find((x) => x.slug === slug); return found && { venue: found }; }), select: (d) => d.venue });
  const [date, setDate] = useState<string | null>(null);
  const [sport, setSport] = useState<string | null>(null);
  const [picked, setPicked] = useState<{ courtId: string; start: string; pricePaise: number }[]>([]);
  const [booking, setBooking] = useState(false);
  const [bookError, setBookError] = useState<string | null>(null);

  // A saved copy can hold an old date, so never start before today.
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
  const firstDay = venue.data && venue.data.today > today ? venue.data.today : today;
  const day = date ?? (venue.data ? firstDay : null);
  const availability = useQuery({
    queryKey: ["availability", slug, day, sport],
    enabled: Boolean(day),
    queryFn: () => api.get<{ courts: CourtAvailability[] }>(`/venues/${slug}/availability?date=${day}${sport ? `&sport=${sport}` : ""}`),
    select: (d) => d.courts,
  });

  const days = useMemo(() => {
    if (!venue.data) return [];
    const n = Math.min(DAYS_SHOWN, venue.data.bookingWindowDays + 1);
    return Array.from({ length: n }, (_, i) => addDays(firstDay, i));
  }, [venue.data, firstDay]);

  if (venue.isPending) return <Loading />;
  if (venue.isError) return <ErrorState message={errorMessage(venue.error)} onRetry={() => void venue.refetch()} />;
  const v = venue.data;
  const total = picked.reduce((s, p) => s + p.pricePaise, 0);
  const width = Dimensions.get("window").width;

  const toggle = (courtId: string, start: string, pricePaise: number) => {
    setBookError(null);
    setPicked((cur) => {
      const has = cur.some((p) => p.courtId === courtId && p.start === start);
      if (has) return cur.filter((p) => !(p.courtId === courtId && p.start === start));
      if (cur.length >= MAX_SLOTS) {
        setBookError(`You can book up to ${MAX_SLOTS} slots at a time.`);
        return cur;
      }
      return [...cur, { courtId, start, pricePaise }];
    });
  };

  const changeDay = (d: string) => {
    setDate(d);
    setPicked([]);
    setBookError(null);
  };

  const book = async () => {
    if (!user) {
      router.push("/login");
      return;
    }
    setBooking(true);
    setBookError(null);
    try {
      const res = await api.post<{ booking: { id: string } }>("/bookings", { venueId: v.id, slots: picked.map(({ courtId, start }) => ({ courtId, start })) });
      setPicked([]);
      router.push({ pathname: "/checkout/[id]", params: { id: res.booking.id } });
    } catch (err) {
      setBookError(errorMessage(err));
      void qc.invalidateQueries({ queryKey: ["availability", slug] });
    } finally {
      setBooking(false);
    }
  };

  const openMaps = () => {
    const label = encodeURIComponent(`${v.name}, ${v.addressLine}, ${v.city}`);
    const url =
      v.latitude != null && v.longitude != null
        ? Platform.select({ ios: `maps:0,0?q=${label}@${v.latitude},${v.longitude}`, default: `geo:${v.latitude},${v.longitude}?q=${v.latitude},${v.longitude}(${label})` })
        : `https://www.google.com/maps/search/?api=1&query=${label}`;
    void Linking.openURL(url).catch(() => Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${label}`));
  };

  return (
    <View style={{ flex: 1 }}>
      <Stack.Screen options={{ title: v.name }} />
      <ScrollView contentContainerStyle={{ paddingBottom: picked.length ? 120 : 32 }}>
        {v.photos.length ? (
          <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false}>
            {v.photos.map((p) => (
              <Image key={p.id} source={{ uri: imageUrl(p.url) }} accessibilityLabel={p.alt} style={{ width, height: width * 0.6 }} contentFit="cover" transition={150} />
            ))}
          </ScrollView>
        ) : null}
        <View style={{ padding: 16, gap: 8 }}>
          <Text style={ui.h1}>{v.name}</Text>
          {v.isSample ? <Tag label="Sample venue for trying out booking" tone="muted" /> : null}
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
            {v.ratingCount > 0 ? (
              <>
                <Ionicons name="star" size={15} color={colors.amber} />
                <Text style={{ fontWeight: "700", color: colors.text }}>{v.ratingAvg.toFixed(1)}</Text>
                <Text style={ui.hint}>({v.ratingCount} reviews) ·</Text>
              </>
            ) : (
              <Text style={ui.hint}>New venue ·</Text>
            )}
            <Text style={ui.hint}>Hosted by {v.hostName}</Text>
          </View>
          <Pressable onPress={openMaps} accessibilityRole="link" accessibilityLabel="Open in maps" style={{ flexDirection: "row", gap: 6, alignItems: "flex-start" }}>
            <Ionicons name="location-outline" size={16} color={colors.brandMid} style={{ marginTop: 2 }} />
            <Text style={[ui.body, { flex: 1 }]}>
              {v.addressLine}, {v.city} {v.pincode} <Text style={{ color: colors.brandMid, fontWeight: "700" }}>Directions</Text>
            </Text>
          </Pressable>
          {v.phone ? (
            <Pressable onPress={() => void Linking.openURL(`tel:${v.phone}`)} accessibilityRole="link" style={{ flexDirection: "row", gap: 6, alignItems: "center" }}>
              <Ionicons name="call-outline" size={16} color={colors.brandMid} />
              <Text style={[ui.body, { color: colors.brandMid, fontWeight: "600" }]}>{v.phone}</Text>
            </Pressable>
          ) : null}
        </View>

        <View style={{ paddingHorizontal: 16, paddingTop: 4 }}>
          <Text style={ui.h2}>Book a slot</Text>
          <Text style={[ui.hint, { marginTop: 2 }]}>Tap one or more free slots, then continue to pay.</Text>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingTop: 12 }}>
          {days.map((d) => {
            const c = dayChip(d);
            const active = d === day;
            return (
              <Pressable
                key={d}
                onPress={() => changeDay(d)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                accessibilityLabel={`${c.top} ${c.bottom} ${c.month}`}
                style={{ width: 58, paddingVertical: 8, borderRadius: radius.md, alignItems: "center", borderWidth: 1, borderColor: active ? colors.brandMid : colors.line, backgroundColor: active ? colors.brandMid : colors.white }}
              >
                <Text style={{ fontSize: 12, color: active ? colors.brandLine : colors.muted }}>{d === firstDay ? "Today" : c.top}</Text>
                <Text style={{ fontSize: 18, fontWeight: "800", color: active ? colors.white : colors.text }}>{c.bottom}</Text>
                <Text style={{ fontSize: 11, color: active ? colors.brandLine : colors.muted }}>{c.month}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
        {v.sports.length > 1 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingTop: 10 }}>
            <Chip label="All sports" active={!sport} onPress={() => { setSport(null); setPicked([]); }} />
            {v.sports.map((s) => (
              <Chip key={s.slug} label={s.name} active={sport === s.slug} onPress={() => { setSport(s.slug); setPicked([]); }} />
            ))}
          </ScrollView>
        ) : null}

        <View style={{ paddingHorizontal: 16, paddingTop: 14, gap: 12 }}>
          {bookError ? <Notice tone="error">{bookError}</Notice> : null}
          {!online && !availability.data ? (
            <Notice tone="warn">You're offline, so we can't check which slots are free. They'll load when you reconnect.</Notice>
          ) : availability.isPending ? (
            <View style={{ height: 160 }}>
              <Loading label="Loading slots…" />
            </View>
          ) : availability.isError ? (
            <ErrorState message={errorMessage(availability.error)} onRetry={() => void availability.refetch()} />
          ) : availability.data.length === 0 ? (
            <Notice>No courts are open on this day. Try another date.</Notice>
          ) : (
            availability.data.map((court) => (
              <View key={court.courtId} style={[ui.card, { padding: 14 }]}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                  <Text style={ui.h3}>{court.name}</Text>
                  <Tag label={`${court.sport.name} · ${court.slotMinutes} min`} />
                </View>
                {court.slots.length === 0 ? (
                  <Text style={ui.hint}>Closed on this day.</Text>
                ) : (
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                    {court.slots.map((s) => {
                      const free = s.status === "available";
                      const on = picked.some((p) => p.courtId === court.courtId && p.start === s.start);
                      return (
                        <Pressable
                          key={s.start}
                          disabled={!free}
                          onPress={() => toggle(court.courtId, s.start, s.pricePaise)}
                          accessibilityRole="checkbox"
                          accessibilityState={{ checked: on, disabled: !free }}
                          accessibilityLabel={`${time(s.start, v.timezone)}, ${free ? rupees(s.pricePaise) : s.status === "booked" ? "booked" : "unavailable"}`}
                          style={{
                            width: "31%",
                            paddingVertical: 8,
                            borderRadius: 10,
                            alignItems: "center",
                            borderWidth: 1,
                            borderColor: on ? colors.amber : free ? colors.brandLine : colors.line,
                            backgroundColor: on ? colors.amber : free ? colors.brandSoft : "#f1f5f9",
                          }}
                        >
                          <Text style={{ fontWeight: "700", fontSize: 14, color: on ? colors.brandDark : free ? colors.brand : "#94a3b8", textDecorationLine: free ? "none" : "line-through" }}>
                            {time(s.start, v.timezone)}
                          </Text>
                          <Text style={{ fontSize: 12, color: on ? colors.brandDark : free ? colors.muted : "#94a3b8" }}>
                            {free ? rupees(s.pricePaise) : s.status === "booked" ? "Booked" : "—"}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                )}
              </View>
            ))
          )}
        </View>

        {v.description ? (
          <View style={{ padding: 16, gap: 6 }}>
            <Text style={ui.h2}>About</Text>
            <Text style={ui.body}>{v.description}</Text>
          </View>
        ) : null}
        {v.amenities.length ? (
          <View style={{ paddingHorizontal: 16, gap: 8 }}>
            <Text style={ui.h2}>Amenities</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              {v.amenities.map((a) => (
                <Tag key={a} label={a} tone="muted" />
              ))}
            </View>
          </View>
        ) : null}
        <View style={{ padding: 16, gap: 6 }}>
          <Text style={ui.h2}>Cancellation</Text>
          <Text style={ui.body}>
            Free cancellation up to {v.freeCancellationHours} hours before your slot.
            {v.lateCancelRefundPct > 0 ? ` After that, you get ${v.lateCancelRefundPct}% back.` : " After that, bookings can't be refunded."}
          </Text>
          {v.rules ? (
            <>
              <Text style={[ui.h2, { marginTop: 10 }]}>House rules</Text>
              <Text style={ui.body}>{v.rules}</Text>
            </>
          ) : null}
        </View>
      </ScrollView>

      {picked.length ? (
        <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, backgroundColor: colors.white, borderTopWidth: 1, borderTopColor: colors.line, paddingHorizontal: 16, paddingTop: 12, paddingBottom: insets.bottom + 12, flexDirection: "row", alignItems: "center", gap: 12 }}>
          <View style={{ flex: 1 }}>
            <Text style={ui.hint}>
              {picked.length} {picked.length === 1 ? "slot" : "slots"}
            </Text>
            <Text style={{ fontSize: 20, fontWeight: "800", color: colors.text }}>{rupees(total)}</Text>
          </View>
          <Button title={user ? "Continue" : "Sign in to book"} onPress={() => void book()} loading={booking} style={{ minWidth: 150 }} />
        </View>
      ) : null}
    </View>
  );
}
