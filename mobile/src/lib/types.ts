// Mirrors the shapes the Catch Your Table API returns (see shared/types.ts in the web app).
export type Role = "PLAYER" | "OWNER" | "ADMIN";

export interface PublicUser {
  id: string;
  email: string;
  name: string;
  phone: string | null;
  avatarUrl: string | null;
  role: Role;
  hasPassword: boolean;
  createdAt: string;
}

export interface SportRef {
  slug: string;
  name: string;
}

export interface VenueCard {
  id: string;
  slug: string;
  name: string;
  city: string;
  addressLine: string;
  latitude: number | null;
  longitude: number | null;
  amenities: string[];
  ratingAvg: number;
  ratingCount: number;
  sports: SportRef[];
  minPricePaise: number | null;
  photo: { url: string; alt: string } | null;
  status: string;
  isSample: boolean;
}

export interface VenueSearchResult {
  venues: VenueCard[];
  total: number;
  page: number;
  pageSize: number;
  pages: number;
}

export interface VenueDetail {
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
  timezone: string;
  amenities: string[];
  rules: string;
  status: string;
  freeCancellationHours: number;
  lateCancelRefundPct: number;
  ratingAvg: number;
  ratingCount: number;
  photos: { id: string; url: string; alt: string; credit: string | null }[];
  courts: { id: string; name: string; sport: SportRef; slotMinutes: number; basePricePaise: number }[];
  sports: SportRef[];
  minPricePaise: number | null;
  isSample: boolean;
  hostName: string;
  bookingWindowDays: number;
  today: string;
}

export type SlotStatus = "available" | "booked" | "past" | "blocked";

export interface SlotView {
  start: string;
  end: string;
  startMinute: number;
  endMinute: number;
  pricePaise: number;
  status: SlotStatus;
}

export interface CourtAvailability {
  courtId: string;
  name: string;
  sport: SportRef;
  slotMinutes: number;
  slots: SlotView[];
}

export type BookingStatus = "PENDING_PAYMENT" | "CONFIRMED" | "CANCELLED" | "EXPIRED" | "COMPLETED";

export interface BookingView {
  id: string;
  code: string;
  status: BookingStatus;
  totalPaise: number;
  subtotalPaise: number;
  holdExpiresAt: string | null;
  createdAt: string;
  cancelledAt: string | null;
  venue: { id: string; slug: string; name: string; addressLine: string; city: string; timezone: string; phone: string | null; photo: { url: string; alt: string } | null; freeCancellationHours: number; lateCancelRefundPct: number };
  slots: { id: string; courtName: string; sport: SportRef; start: string; end: string; pricePaise: number }[];
  payment: { status: string; method: string | null; amountPaise: number; reference: string | null } | null;
  refunds: { amountPaise: number; status: string; createdAt: string }[];
  canCancel: boolean;
  cancelRefundPct: number | null;
}

export type SkillLevel = "ANY" | "BEGINNER" | "INTERMEDIATE" | "ADVANCED";

export interface GameCard {
  id: string;
  title: string;
  sport: SportRef;
  city: string;
  place: string;
  venue: { slug: string; name: string } | null;
  startsAt: string;
  endsAt: string;
  maxPlayers: number;
  playerCount: number;
  skillLevel: SkillLevel;
  feePaise: number;
  status: "OPEN" | "FULL" | "CANCELLED" | "COMPLETED";
  hostName: string;
}

export interface GameDetail extends GameCard {
  description: string;
  players: { name: string; isHost: boolean }[];
  isHost: boolean;
  joined: boolean;
  hostPhone: string | null;
}

export interface CoachCard {
  slug: string;
  name: string;
  headline: string;
  sports: SportRef[];
  city: string;
  hourlyRatePaise: number;
  experienceYears: number;
  photoUrl: string | null;
}

export interface CoachDetail extends CoachCard {
  bio: string;
  certifications: string[];
  isSelf: boolean;
}

export interface CoachRequestView {
  id: string;
  status: "PENDING" | "ACCEPTED" | "DECLINED" | "CANCELLED";
  message: string;
  preferredAt: string | null;
  createdAt: string;
  coach: { slug: string; name: string; email: string | null; phone: string | null };
}
