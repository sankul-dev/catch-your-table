import Constants from "expo-constants";

/** The live site. Override with EXPO_PUBLIC_API_URL (for example http://192.168.1.10:5173 during development). */
export const SITE_URL = (process.env.EXPO_PUBLIC_API_URL || (Constants.expoConfig?.extra?.siteUrl as string | undefined) || "https://catch-your-table.vercel.app").replace(/\/$/, "");
export const API_URL = `${SITE_URL}/api`;

/** Venue photos can be stored as site-relative paths ("/images/…"); the app needs full URLs. */
export function imageUrl(url: string): string {
  return /^https?:\/\//i.test(url) ? url : `${SITE_URL}${url.startsWith("/") ? "" : "/"}${url}`;
}
