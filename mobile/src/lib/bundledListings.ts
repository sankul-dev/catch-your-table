// Written by listings/sync-mobile.mjs. Don't edit by hand.
import type { CityPlaces, PlaceCity } from "./places";
import type { VenueDetail } from "./types";
import index from "../../assets/listings/index.json";
import venues from "../../assets/listings/venues.json";
import pune from "../../assets/listings/pune.json";

export const bundledCities = index.cities as PlaceCity[];
export const bundledPlaces = { pune } as unknown as Record<string, CityPlaces | undefined>;
export const bundledVenues = venues.venues as VenueDetail[];
