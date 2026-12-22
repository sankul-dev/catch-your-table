import { Stack, useLocalSearchParams } from "expo-router";
import { Linking, ScrollView, Text, View } from "react-native";
import { placeAddress, PlaceTags } from "@/components/PlaceCardView";
import { Button, Card, Empty, Loading, styles as ui } from "@/components/ui";
import { SITE_URL } from "@/lib/config";
import { usePlaces } from "@/lib/offline";

export default function PlaceScreen() {
  const { city, slug } = useLocalSearchParams<{ city: string; slug: string }>();
  const places = usePlaces([city]);
  const data = places.cities[0];
  const place = data?.listings.find((p) => p.slug === slug);
  if (places.isPending) return <Loading />;
  if (!place || !data) return <Empty icon="location-outline" title="We don't list this place any more" body="It may have closed or changed its name." />;

  const open = (url: string) => void Linking.openURL(url).catch(() => undefined);
  const search = encodeURIComponent([place.name, place.address, place.area].filter(Boolean).join(", "));
  const updated = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }).format(new Date(data.updatedAt));

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 40 }}>
      <Stack.Screen options={{ title: place.name }} />
      <Text style={ui.h1}>{place.name}</Text>
      <Text style={ui.body}>{placeAddress(place)}</Text>
      <PlaceTags place={place} />
      {place.hours ? <Text style={ui.body}>Hours: {place.hours}</Text> : null}
      <Card>
        <Text style={ui.h3}>You can't book this place here yet</Text>
        <Text style={[ui.body, { marginTop: 4, marginBottom: 14 }]}>We don't have its prices or free slots. Contact the venue directly to check timings and book.</Text>
        <View style={{ gap: 10 }}>
          {place.phone ? <Button title={`Call ${place.phone}`} icon="call-outline" onPress={() => open(`tel:${place.phone}`)} /> : null}
          <Button title="Directions" icon="navigate-outline" variant="secondary" onPress={() => open(`https://www.google.com/maps/dir/?api=1&destination=${place.lat},${place.lng}`)} />
          <Button title="Reviews on Google Maps" icon="open-outline" variant="secondary" onPress={() => open(`https://www.google.com/maps/search/?api=1&query=${search}`)} />
          {place.website ? <Button title="Website" icon="globe-outline" variant="secondary" onPress={() => open(place.website!)} /> : null}
        </View>
      </Card>
      <Button title="Is this your venue? List it free" variant="ghost" onPress={() => open(`${SITE_URL}/list-your-venue`)} />
      <Text style={ui.hint}>
        Updated {updated}. Listings from Overture Maps Foundation and © OpenStreetMap contributors. Details can be out of date, so call before you go. Something wrong, or want this removed? Contact us from the website.
      </Text>
    </ScrollView>
  );
}
