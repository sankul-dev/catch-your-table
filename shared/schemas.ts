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
