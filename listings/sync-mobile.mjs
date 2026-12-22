// Copies the listings into the mobile app so they show on first open, even without internet.
// node listings/sync-mobile.mjs [API address]   Also refreshes the saved sample venues when an API address is given.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";

const from = new URL("./data/", import.meta.url);
const to = new URL("../mobile/assets/listings/", import.meta.url);
const index = JSON.parse(readFileSync(new URL("index.json", from), "utf8"));
const cities = index.cities.map((c) => c.slug);
for (const file of readdirSync(from)) writeFileSync(new URL(file, to), JSON.stringify(JSON.parse(readFileSync(new URL(file, from), "utf8"))) + "\n");
writeFileSync(
  new URL("../mobile/src/lib/bundledListings.ts", import.meta.url),
  `// Written by listings/sync-mobile.mjs. Don't edit by hand.
import type { CityPlaces, PlaceCity } from "./places";
import type { VenueDetail } from "./types";
import index from "../../assets/listings/index.json";
import venues from "../../assets/listings/venues.json";

export const bundledCities = index.cities as PlaceCity[];
// Each city is read only when it is first needed, so the app opens faster.
const cities: Record<string, () => unknown> = {
${cities.map((c) => `  ${c}: () => require("../../assets/listings/${c}.json"),`).join("\n")}
};
export const bundledPlaces = (slug: string) => cities[slug]?.() as CityPlaces | undefined;
export const bundledVenues = venues.venues as VenueDetail[];
`,
);
if (process.argv[2]) {
  const res = await fetch(`${process.argv[2]}/api/venues/offline-copy`);
  const { venues } = await res.json();
  // Only the made-up samples ship with the app. Real venues are always loaded live.
  writeFileSync(new URL("venues.json", to), JSON.stringify({ venues: venues.filter((v) => v.isSample) }) + "\n");
}
