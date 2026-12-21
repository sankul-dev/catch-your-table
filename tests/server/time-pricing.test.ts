import { describe, expect, it } from "vitest";
import { priceForSlot, platformFee } from "../../server/services/pricing.js";
import { addDays, dayOfWeek, isValidDateString, localToUtc, utcToLocal } from "../../server/services/time.js";

describe("time helpers", () => {
  it("converts IST local times to UTC and back", () => {
    const utc = localToUtc("2027-01-15", 18 * 60, "Asia/Kolkata");
    expect(utc.toISOString()).toBe("2027-01-15T12:30:00.000Z");
    expect(utcToLocal(utc, "Asia/Kolkata")).toEqual({ date: "2027-01-15", minutes: 1080, dayOfWeek: 5 });
  });
  it("handles midnight close (1440) as the next day", () => {
    expect(localToUtc("2027-01-15", 1440, "Asia/Kolkata").toISOString()).toBe("2027-01-15T18:30:00.000Z");
  });
  it("handles DST zones correctly", () => {
    // 2027-03-14 is the US DST start; 10:00 New York is UTC-4.
    expect(localToUtc("2027-03-14", 600, "America/New_York").toISOString()).toBe("2027-03-14T14:00:00.000Z");
  });
  it("validates calendar dates", () => {
    expect(isValidDateString("2027-02-28")).toBe(true);
    expect(isValidDateString("2027-02-29")).toBe(false);
    expect(isValidDateString("2027-13-01")).toBe(false);
    expect(isValidDateString("27-01-01")).toBe(false);
  });
  it("adds days across months and knows weekdays", () => {
    expect(addDays("2027-01-31", 1)).toBe("2027-02-01");
    expect(dayOfWeek("2027-01-17")).toBe(0);
  });
});

describe("pricing", () => {
  const rules = [
    { dayOfWeek: null, startMinute: 1080, endMinute: 1320, pricePaise: 70000 },
    { dayOfWeek: 6, startMinute: 0, endMinute: 1440, pricePaise: 80000 },
    { dayOfWeek: null, startMinute: 1200, endMinute: 1260, pricePaise: 75000 },
  ];
  it("uses the base price outside any rule", () => expect(priceForSlot(50000, rules, 2, 600)).toBe(50000));
  it("applies an every-day peak window", () => expect(priceForSlot(50000, rules, 2, 1080)).toBe(70000));
  it("prefers the narrower window when equally specific", () => expect(priceForSlot(50000, rules, 2, 1200)).toBe(75000));
  it("prefers a weekday-specific rule", () => expect(priceForSlot(50000, rules, 6, 1200)).toBe(80000));
  it("window end is exclusive", () => expect(priceForSlot(50000, rules, 2, 1320)).toBe(50000));
  it("computes commission to the paisa", () => {
    expect(platformFee(100000, 10)).toBe(10000);
    expect(platformFee(33333, 10)).toBe(3333);
  });
});
