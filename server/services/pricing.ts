export interface Rule {
  dayOfWeek: number | null;
  startMinute: number;
  endMinute: number;
  pricePaise: number;
}

/**
 * Price of a slot starting at `minute` on `dow`. A rule for that specific weekday
 * beats an every-day rule; among equals, the narrower window wins.
 */
export function priceForSlot(basePricePaise: number, rules: Rule[], dow: number, minute: number): number {
  let best: Rule | undefined;
  for (const r of rules) {
    if (r.dayOfWeek !== null && r.dayOfWeek !== dow) continue;
    if (minute < r.startMinute || minute >= r.endMinute) continue;
    if (!best) {
      best = r;
      continue;
    }
    const specific = (r.dayOfWeek !== null ? 1 : 0) - (best.dayOfWeek !== null ? 1 : 0);
    if (specific > 0 || (specific === 0 && r.endMinute - r.startMinute < best.endMinute - best.startMinute)) best = r;
  }
  return best ? best.pricePaise : basePricePaise;
}

/** Platform commission on a subtotal, rounded to the nearest paisa. */
export function platformFee(subtotalPaise: number, pct: number): number {
  return Math.round((subtotalPaise * pct) / 100);
}
