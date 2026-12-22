// Written by listings/sync-mobile.mjs. Don't edit by hand.
import type { CityPlaces, PlaceCity } from "./places";
import type { VenueDetail } from "./types";
import index from "../../assets/listings/index.json";
import venues from "../../assets/listings/venues.json";
import pune from "../../assets/listings/pune.json";
import mumbai from "../../assets/listings/mumbai.json";
import bengaluru from "../../assets/listings/bengaluru.json";
import hyderabad from "../../assets/listings/hyderabad.json";
import delhi from "../../assets/listings/delhi.json";
import chennai from "../../assets/listings/chennai.json";
import ahmedabad from "../../assets/listings/ahmedabad.json";
import kolkata from "../../assets/listings/kolkata.json";

export const bundledCities = index.cities as PlaceCity[];
export const bundledPlaces = { pune, mumbai, bengaluru, hyderabad, delhi, chennai, ahmedabad, kolkata } as unknown as Record<string, CityPlaces | undefined>;
export const bundledVenues = venues.venues as VenueDetail[];
