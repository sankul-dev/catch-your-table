import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { SlotView, VenueCard, VenueStatus } from "../../shared/types";
import { api } from "./api";

export interface OwnerVenue {
  id: string;
  slug: string;
  name: string;
  description: string;
  addressLine: string;
  city: string;
  state: string;
  pincode: string;
  latitude: number | null;
  longitude: number | null;
  phone: string | null;
  amenities: string[];
  rules: string;
  status: VenueStatus;
  rejectionReason: string | null;
  freeCancellationHours: number;
  lateCancelRefundPct: number;
  photos: { id: string; url: string; alt: string; credit: string | null; sortOrder: number }[];
  openingHours: { dayOfWeek: number; opensAt: number; closesAt: number }[];
  courts: {
    id: string;
    name: string;
    slotMinutes: number;
    basePricePaise: number;
    active: boolean;
    sport: { slug: string; name: string };
    pricingRules: { id: string; dayOfWeek: number | null; startMinute: number; endMinute: number; pricePaise: number }[];
  }[];
}

export type OwnerVenueListItem = VenueCard & { rejectionReason: string | null; courtCount: number };

export function useOwnerVenues() {
  return useQuery({ queryKey: ["owner", "venues"], queryFn: () => api.get<{ venues: OwnerVenueListItem[] }>("/owner/venues").then((r) => r.venues) });
}

export function useOwnerVenue(id: string) {
  return useQuery({ queryKey: ["owner", "venue", id], queryFn: () => api.get<{ venue: OwnerVenue }>(`/owner/venues/${id}`).then((r) => r.venue) });
}

export interface CalendarSlot extends SlotView {
  booking: { id: string; code: string; source: "ONLINE" | "WALK_IN" | "BLOCK"; status: string; note: string | null; playerName: string | null; playerPhone: string | null } | null;
}

export function useOwnerCalendar(venueId: string, date: string) {
  return useQuery({
    queryKey: ["owner", "calendar", venueId, date],
    queryFn: () =>
      api.get<{ date: string; courts: { courtId: string; name: string; sport: { slug: string; name: string }; slotMinutes: number; slots: CalendarSlot[] }[] }>(`/owner/venues/${venueId}/calendar?date=${date}`),
    refetchInterval: 60_000,
  });
}

export interface OwnerStats {
  days: number;
  onlineBookings: number;
  cancelledBookings: number;
  grossPaise: number;
  refundsPaise: number;
  commissionPaise: number;
  payoutPaise: number;
  walkInPaise: number;
  series: { date: string; netPaise: number }[];
}

export function useOwnerStats(days: number, venueId?: string) {
  return useQuery({
    queryKey: ["owner", "stats", days, venueId ?? "all"],
    queryFn: () => api.get<OwnerStats>(`/owner/stats?days=${days}${venueId ? `&venueId=${venueId}` : ""}`),
  });
}

export interface OwnerBooking {
  id: string;
  code: string;
  status: string;
  source: "ONLINE" | "WALK_IN" | "BLOCK";
  totalPaise: number;
  platformFeePaise: number;
  note: string | null;
  createdAt: string;
  venueName: string;
  player: { name: string; phone: string | null; email: string } | null;
  slots: { courtName: string; start: string; end: string }[];
}

export function useOwnerBookings(scope: string, page: number, venueId?: string) {
  return useQuery({
    queryKey: ["owner", "bookings", scope, page, venueId ?? "all"],
    queryFn: () => api.get<{ bookings: OwnerBooking[]; total: number; pages: number }>(`/owner/bookings?scope=${scope}&page=${page}${venueId ? `&venueId=${venueId}` : ""}`),
  });
}

export const VENUE_STATUS: Record<VenueStatus, { label: string; className: string }> = {
  DRAFT: { label: "Draft", className: "bg-slate-100 text-slate-700" },
  PENDING_REVIEW: { label: "In review", className: "bg-amber-100 text-amber-800" },
  APPROVED: { label: "Live", className: "bg-emerald-100 text-emerald-800" },
  REJECTED: { label: "Changes needed", className: "bg-red-100 text-red-700" },
  SUSPENDED: { label: "Suspended", className: "bg-red-100 text-red-700" },
};

/** Run an owner API call that returns the updated venue, and refresh the cached copies. */
export function useVenueMutation(venueId: string) {
  const qc = useQueryClient();
  return async (call: () => Promise<{ venue: OwnerVenue }>) => {
    const { venue } = await call();
    qc.setQueryData(["owner", "venue", venueId], venue);
    void qc.invalidateQueries({ queryKey: ["owner", "venues"] });
    return venue;
  };
}

/** Mirrors the server's checklist so owners see what's missing before they submit. */
export function venueProblems(v: OwnerVenue): string[] {
  const problems: string[] = [];
  if (v.description.trim().length < 30) problems.push("Write a description of at least 30 characters");
  if (v.latitude === null || v.longitude === null) problems.push("Set the venue's location on the map");
  if (v.openingHours.length === 0) problems.push("Open the venue on at least one day");
  if (!v.courts.some((c) => c.active)) problems.push("Add at least one active court");
  if (v.photos.length === 0) problems.push("Add at least one photo");
  return problems;
}

export function venueToInput(v: OwnerVenue) {
  return {
    name: v.name,
    description: v.description,
    addressLine: v.addressLine,
    city: v.city,
    state: v.state,
    pincode: v.pincode,
    latitude: v.latitude,
    longitude: v.longitude,
    phone: v.phone ?? "",
    amenities: v.amenities,
    rules: v.rules,
    freeCancellationHours: v.freeCancellationHours,
    lateCancelRefundPct: v.lateCancelRefundPct,
  };
}

export const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;
/** Monday-first display order (dayOfWeek 0 = Sunday). */
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;

export function minutesToInput(min: number): string {
  const m = min % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

/** "HH:MM" to minutes. When `endOfDay` is set, "00:00" means midnight at the end of the day (1440). */
export function inputToMinutes(value: string, endOfDay = false): number | null {
  const match = /^(\d{2}):(\d{2})$/.exec(value);
  if (!match) return null;
  const min = Number(match[1]) * 60 + Number(match[2]);
  return endOfDay && min === 0 ? 1440 : min;
}
