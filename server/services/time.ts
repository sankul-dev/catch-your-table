// Venue-local time helpers. Dates are "YYYY-MM-DD" strings in the venue's time zone;
// times of day are minutes after local midnight.

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isValidDateString(s: string): boolean {
  if (!DATE_RE.test(s)) return false;
  const [y, m, d] = s.split("-").map(Number) as [number, number, number];
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/** Offset (minutes east of UTC) of `timeZone` at the given instant. */
export function tzOffsetMinutes(timeZone: string, at: Date): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(at);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return Math.round((asUtc - at.getTime()) / 60000);
}

/** The UTC instant for a local date + minutes after local midnight. */
export function localToUtc(date: string, minutes: number, timeZone: string): Date {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  const naive = Date.UTC(y, m - 1, d, 0, minutes);
  // Two passes handle DST boundaries correctly in zones that have them.
  let offset = tzOffsetMinutes(timeZone, new Date(naive));
  offset = tzOffsetMinutes(timeZone, new Date(naive - offset * 60000));
  return new Date(naive - offset * 60000);
}

/** Local calendar date and minute-of-day for a UTC instant. */
export function utcToLocal(at: Date, timeZone: string): { date: string; minutes: number; dayOfWeek: number } {
  const local = new Date(at.getTime() + tzOffsetMinutes(timeZone, at) * 60000);
  const date = local.toISOString().slice(0, 10);
  return { date, minutes: local.getUTCHours() * 60 + local.getUTCMinutes(), dayOfWeek: local.getUTCDay() };
}

export function dayOfWeek(date: string): number {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function todayIn(timeZone: string, now = new Date()): string {
  return utcToLocal(now, timeZone).date;
}

export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}
