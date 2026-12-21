const IST = "Asia/Kolkata";

export function rupees(paise: number | null | undefined): string {
  if (paise == null) return "";
  const r = paise / 100;
  return `₹${r.toLocaleString("en-IN", { maximumFractionDigits: r % 1 === 0 ? 0 : 2, minimumFractionDigits: r % 1 === 0 ? 0 : 2 })}`;
}

function parts(iso: string, opts: Intl.DateTimeFormatOptions, timeZone = IST) {
  return new Intl.DateTimeFormat("en-IN", { ...opts, timeZone }).format(new Date(iso));
}

/** "7:00 am" */
export function time(iso: string, timeZone = IST): string {
  return parts(iso, { hour: "numeric", minute: "2-digit", hour12: true }, timeZone).replace(/\s?(AM|PM)$/i, (m) => ` ${m.trim().toLowerCase()}`);
}

/** "Wed, 23 Dec" */
export function shortDate(iso: string, timeZone = IST): string {
  return parts(iso, { weekday: "short", day: "numeric", month: "short" }, timeZone);
}

/** "Wednesday, 23 December 2026" */
export function longDate(iso: string, timeZone = IST): string {
  return parts(iso, { weekday: "long", day: "numeric", month: "long", year: "numeric" }, timeZone);
}

export function timeRange(start: string, end: string, timeZone = IST): string {
  return `${time(start, timeZone)} – ${time(end, timeZone)}`;
}

/** Adds days to a YYYY-MM-DD date string. */
export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Labels for the date chips: { top: "Wed", bottom: "23" } */
export function dayChip(date: string): { top: string; bottom: string; month: string } {
  const d = new Date(`${date}T12:00:00Z`);
  return {
    top: new Intl.DateTimeFormat("en-IN", { weekday: "short", timeZone: "UTC" }).format(d),
    bottom: String(d.getUTCDate()),
    month: new Intl.DateTimeFormat("en-IN", { month: "short", timeZone: "UTC" }).format(d),
  };
}

export const SKILL_LABEL = { ANY: "All levels", BEGINNER: "Beginner", INTERMEDIATE: "Intermediate", ADVANCED: "Advanced" } as const;

export const STATUS_LABEL = {
  PENDING_PAYMENT: "Awaiting payment",
  CONFIRMED: "Confirmed",
  CANCELLED: "Cancelled",
  EXPIRED: "Expired",
  COMPLETED: "Completed",
} as const;

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
}
