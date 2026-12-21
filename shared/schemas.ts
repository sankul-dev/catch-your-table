// Validation rules shared by the browser and the API, so both reject the same input.
import { z } from "zod";

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, "Email is too long")
  .email("Enter a valid email address");

export const passwordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(128, "Password must be at most 128 characters")
  .regex(/[A-Za-z]/, "Password must contain a letter")
  .regex(/[0-9]/, "Password must contain a number");

export const nameSchema = z
  .string()
  .trim()
  .min(2, "Name must be at least 2 characters")
  .max(80, "Name must be at most 80 characters");

// Indian mobile numbers: 10 digits starting 6-9, optional +91 prefix.
export const phoneSchema = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s-]/g, ""))
  .pipe(z.string().regex(/^(\+91)?[6-9]\d{9}$/, "Enter a valid 10-digit Indian mobile number"))
  .transform((v) => (v.startsWith("+91") ? v : `+91${v}`));

export const registerSchema = z.object({
  name: nameSchema,
  email: emailSchema,
  password: passwordSchema,
  role: z.enum(["PLAYER", "OWNER"]).default("PLAYER"),
});
export type RegisterInput = z.input<typeof registerSchema>;

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Enter your password").max(128),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const googleLoginSchema = z.object({
  credential: z.string().min(10).max(4096),
  role: z.enum(["PLAYER", "OWNER"]).optional(),
});

export const forgotPasswordSchema = z.object({ email: emailSchema });

export const resetPasswordSchema = z.object({
  token: z.string().min(20).max(200),
  password: passwordSchema,
});

export const updateProfileSchema = z.object({
  name: nameSchema.optional(),
  phone: phoneSchema.nullable().optional(),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: passwordSchema,
});

export const CONTACT_TOPICS = ["Booking help", "Payments & refunds", "Listing my venue", "Coaching", "Feedback", "Other"] as const;

export const contactSchema = z.object({
  name: nameSchema,
  email: emailSchema,
  topic: z.enum(CONTACT_TOPICS, { message: "Choose a topic" }),
  message: z.string().trim().min(10, "Please write at least 10 characters").max(4000, "Message is too long"),
});

// ---------- Venues ----------

export const AMENITIES = [
  "Parking",
  "Changing rooms",
  "Showers",
  "Drinking water",
  "Washrooms",
  "Floodlights",
  "Equipment on rent",
  "Cafeteria",
  "First aid",
  "Seating area",
  "Air conditioned",
  "Wi-Fi",
  "Coaching available",
  "Lockers",
] as const;

export const INDIAN_STATES = [
  "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chhattisgarh", "Goa", "Gujarat", "Haryana", "Himachal Pradesh",
  "Jharkhand", "Karnataka", "Kerala", "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya", "Mizoram", "Nagaland", "Odisha",
  "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal",
  "Andaman and Nicobar Islands", "Chandigarh", "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Jammu and Kashmir",
  "Ladakh", "Lakshadweep", "Puducherry",
] as const;

const optionalCoord = (min: number, max: number) =>
  z.preprocess((v) => (v === "" || v === null || v === undefined ? null : Number(v)), z.number().min(min).max(max).nullable());

export const venueSchema = z.object({
  name: z.string().trim().min(3, "Name must be at least 3 characters").max(100),
  description: z.string().trim().max(3000).default(""),
  addressLine: z.string().trim().min(5, "Enter the street address").max(200),
  city: z.string().trim().min(2, "Enter the city").max(60),
  state: z.enum(INDIAN_STATES, { message: "Choose a state" }),
  pincode: z.string().trim().regex(/^[1-9]\d{5}$/, "Enter a valid 6-digit PIN code"),
  latitude: optionalCoord(-90, 90),
  longitude: optionalCoord(-180, 180),
  phone: z.preprocess((v) => (v === "" ? null : v), phoneSchema.nullable()).optional(),
  amenities: z.array(z.enum(AMENITIES)).max(AMENITIES.length).default([]),
  rules: z.string().trim().max(2000).default(""),
  freeCancellationHours: z.coerce.number().int().min(0, "Can't be negative").max(168, "At most 7 days (168 hours)").default(24),
  lateCancelRefundPct: z.coerce.number().int().min(0).max(100).default(0),
});
export type VenueInput = z.input<typeof venueSchema>;

export const openingHoursSchema = z
  .array(
    z
      .object({
        dayOfWeek: z.number().int().min(0).max(6),
        closed: z.boolean(),
        opensAt: z.number().int().min(0).max(1440),
        closesAt: z.number().int().min(0).max(1440),
      })
      .refine((h) => h.closed || h.closesAt > h.opensAt, { message: "Closing time must be after opening time", path: ["closesAt"] }),
  )
  .length(7, "Provide all 7 days")
  .refine((days) => new Set(days.map((d) => d.dayOfWeek)).size === 7, "Each day must appear once");

export const rupeesToPaise = z.coerce
  .number({ message: "Enter a price" })
  .min(0, "Price can't be negative")
  .max(100000, "Price looks too high")
  .transform((r) => Math.round(r * 100));

export const SLOT_LENGTHS = [30, 45, 60, 90, 120] as const;

export const courtSchema = z.object({
  name: z.string().trim().min(1, "Give the court a name").max(60),
  sportSlug: z.string({ message: "Choose a sport" }).min(1, "Choose a sport"),
  slotMinutes: z.coerce.number().refine((n) => (SLOT_LENGTHS as readonly number[]).includes(n), "Choose a slot length"),
  basePrice: rupeesToPaise,
  active: z.boolean().default(true),
});
export type CourtInput = z.input<typeof courtSchema>;

export const pricingRulesSchema = z
  .array(
    z
      .object({
        dayOfWeek: z.number().int().min(0).max(6).nullable(),
        startMinute: z.number().int().min(0).max(1440),
        endMinute: z.number().int().min(0).max(1440),
        price: rupeesToPaise,
      })
      .refine((r) => r.endMinute > r.startMinute, { message: "End must be after start", path: ["endMinute"] }),
  )
  .max(30);

export const photoSchema = z.object({
  url: z
    .string()
    .trim()
    .url("Enter a valid image URL")
    .refine((u) => u.startsWith("https://") || u.startsWith("/"), "Image URL must use https"),
  alt: z.string().trim().max(150).default(""),
  credit: z.string().trim().max(150).optional(),
});

export const venueSearchSchema = z.object({
  city: z.string().trim().max(60).optional(),
  sport: z.string().trim().max(40).optional(),
  q: z.string().trim().max(80).optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  minPrice: z.coerce.number().min(0).optional(),
  maxPrice: z.coerce.number().min(0).optional(),
  amenities: z.preprocess((v) => (typeof v === "string" ? v.split(",").filter(Boolean) : v), z.array(z.string()).optional()),
  sort: z.enum(["recommended", "rating", "price_asc", "price_desc", "newest"]).default("recommended"),
  page: z.coerce.number().int().min(1).max(500).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(12),
});

// ---------- Games ----------

export const SKILL_LEVELS = ["ANY", "BEGINNER", "INTERMEDIATE", "ADVANCED"] as const;
export const SKILL_LABEL: Record<(typeof SKILL_LEVELS)[number], string> = {
  ANY: "All levels",
  BEGINNER: "Beginner",
  INTERMEDIATE: "Intermediate",
  ADVANCED: "Advanced",
};
export const GAME_DURATIONS = [30, 60, 90, 120, 150, 180, 240] as const;

export const gameSchema = z
  .object({
    title: z.string().trim().min(5, "Title must be at least 5 characters").max(80),
    sportSlug: z.string({ message: "Choose a sport" }).min(1, "Choose a sport"),
    description: z.string().trim().max(1000).default(""),
    venueId: z.preprocess((v) => (v === "" ? undefined : v), z.string().max(40).optional()),
    addressText: z.preprocess((v) => (v === "" ? undefined : v), z.string().trim().min(5, "Enter where you'll play").max(200).optional()),
    city: z.preprocess((v) => (v === "" ? undefined : v), z.string().trim().min(2, "Enter the city").max(60).optional()),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date"),
    startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Choose a start time"),
    durationMinutes: z.coerce.number().refine((n) => (GAME_DURATIONS as readonly number[]).includes(n), "Choose a duration"),
    maxPlayers: z.coerce.number({ message: "Enter the number of players" }).int("Use a whole number").min(2, "At least 2 players").max(50, "At most 50 players"),
    skillLevel: z.enum(SKILL_LEVELS).default("ANY"),
    feeRupees: z.coerce.number().min(0, "Can't be negative").max(10000, "At most ₹10,000").default(0),
  })
  .superRefine((g, ctx) => {
    if (!g.venueId) {
      if (!g.addressText) ctx.addIssue({ code: "custom", path: ["addressText"], message: "Choose a venue or enter where you'll play" });
      if (!g.city) ctx.addIssue({ code: "custom", path: ["city"], message: "Enter the city" });
    }
  });
export type GameInput = z.input<typeof gameSchema>;

// ---------- Coaches ----------

export const coachProfileSchema = z.object({
  headline: z.string().trim().min(10, "Headline must be at least 10 characters").max(100),
  bio: z.string().trim().min(50, "Tell players about yourself in at least 50 characters").max(2000),
  sports: z.array(z.string().min(1).max(40)).min(1, "Choose at least one sport").max(5, "Choose at most 5 sports"),
  city: z.string().trim().min(2, "Enter the city").max(60),
  hourlyRate: z.coerce.number({ message: "Enter your rate" }).min(0, "Can't be negative").max(20000, "At most ₹20,000 an hour"),
  experienceYears: z.coerce.number().int("Use a whole number").min(0).max(60, "At most 60 years"),
  certifications: z.array(z.string().trim().min(2).max(100)).max(10).default([]),
  photoUrl: z.preprocess(
    (v) => (v === "" ? null : v),
    z.string().trim().url("Enter a valid image URL").refine((u) => u.startsWith("https://"), "Image URL must use https").nullable().optional(),
  ),
});
export type CoachProfileInput = z.input<typeof coachProfileSchema>;

export const coachRequestSchema = z.object({
  message: z.string().trim().min(20, "Write at least 20 characters so the coach knows what you need").max(1000),
  preferredAt: z.preprocess((v) => (v === "" ? undefined : v), z.string().datetime({ offset: true }).optional()),
});
