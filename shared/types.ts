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

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    fields?: Record<string, string>;
  };
}

export type VenueStatus = "DRAFT" | "PENDING_REVIEW" | "APPROVED" | "REJECTED" | "SUSPENDED";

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
  ratingAvg: number;
  ratingCount: number;
  amenities: string[];
  sports: SportRef[];
  minPricePaise: number | null;
  photo: { url: string; alt: string } | null;
  status: VenueStatus;
  /** One of our made-up demo venues, not a real place. */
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
  status: VenueStatus;
  freeCancellationHours: number;
  lateCancelRefundPct: number;
  ratingAvg: number;
  ratingCount: number;
  photos: { id: string; url: string; alt: string; credit: string | null }[];
  openingHours: { dayOfWeek: number; opensAt: number; closesAt: number }[];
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

export type SkillLevel = "ANY" | "BEGINNER" | "INTERMEDIATE" | "ADVANCED";
export type GameStatus = "OPEN" | "FULL" | "CANCELLED" | "COMPLETED";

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
  status: GameStatus;
  hostName: string;
}

export interface GameDetail extends GameCard {
  description: string;
  latitude: number | null;
  longitude: number | null;
  players: { name: string; isHost: boolean }[];
  isHost: boolean;
  joined: boolean;
  /** Shared only with players who have joined. */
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

export type CoachRequestStatus = "PENDING" | "ACCEPTED" | "DECLINED" | "CANCELLED";

export interface CoachRequestView {
  id: string;
  status: CoachRequestStatus;
  message: string;
  preferredAt: string | null;
  createdAt: string;
  coach: { slug: string; name: string; email: string | null; phone: string | null };
  player: { name: string; email: string | null; phone: string | null };
}
