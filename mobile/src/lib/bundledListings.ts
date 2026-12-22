// Written by listings/sync-mobile.mjs. Don't edit by hand.
import type { CityPlaces, PlaceCity } from "./places";
import type { VenueDetail } from "./types";
import index from "../../assets/listings/index.json";
import venues from "../../assets/listings/venues.json";

export const bundledCities = index.cities as PlaceCity[];
// Each city is read only when it is first needed, so the app opens faster.
const cities: Record<string, () => unknown> = {
  pune: () => require("../../assets/listings/pune.json"),
  mumbai: () => require("../../assets/listings/mumbai.json"),
  bengaluru: () => require("../../assets/listings/bengaluru.json"),
  hyderabad: () => require("../../assets/listings/hyderabad.json"),
  delhi: () => require("../../assets/listings/delhi.json"),
  chennai: () => require("../../assets/listings/chennai.json"),
  ahmedabad: () => require("../../assets/listings/ahmedabad.json"),
  kolkata: () => require("../../assets/listings/kolkata.json"),
};
export const bundledPlaces = (slug: string) => cities[slug]?.() as CityPlaces | undefined;
export const bundledVenues = venues.venues as VenueDetail[];
