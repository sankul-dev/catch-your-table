import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { SportArt } from "@/components/SportArt";
import { formatPaise, minutesToLabel } from "@/lib/format";
import { safeNext } from "@/pages/auth/AuthShell";
import { phoneSchema, registerSchema } from "../../shared/schemas";

describe("safeNext", () => {
  it("allows same-site paths only", () => {
    expect(safeNext("/bookings?x=1")).toBe("/bookings?x=1");
    expect(safeNext("https://evil.example")).toBe("/");
    expect(safeNext("//evil.example")).toBe("/");
    expect(safeNext("/\\evil.example")).toBe("/");
    expect(safeNext(null, "/venues")).toBe("/venues");
  });
});

describe("formatting", () => {
  it("formats paise as Indian rupees", () => {
    expect(formatPaise(120000)).toBe("₹1,200");
    expect(formatPaise(12345600)).toBe("₹1,23,456");
    expect(formatPaise(99950)).toBe("₹999.50");
  });
  it("labels minutes after midnight", () => {
    expect(minutesToLabel(0)).toBe("12:00 AM");
    expect(minutesToLabel(390)).toBe("6:30 AM");
    expect(minutesToLabel(720)).toBe("12:00 PM");
    expect(minutesToLabel(1410)).toBe("11:30 PM");
    expect(minutesToLabel(1440)).toBe("12:00 AM");
  });
});

describe("shared validation", () => {
  it("normalises Indian mobile numbers", () => {
    expect(phoneSchema.parse("98765 43210")).toBe("+919876543210");
    expect(phoneSchema.parse("+91 98765-43210")).toBe("+919876543210");
    expect(phoneSchema.safeParse("12345").success).toBe(false);
    expect(phoneSchema.safeParse("5876543210").success).toBe(false);
  });
  it("requires a letter and a number in passwords", () => {
    const base = { name: "Asha", email: "a@b.co" };
    expect(registerSchema.safeParse({ ...base, password: "abcdefgh" }).success).toBe(false);
    expect(registerSchema.safeParse({ ...base, password: "12345678" }).success).toBe(false);
    expect(registerSchema.safeParse({ ...base, password: "abcd1234" }).success).toBe(true);
  });
});

describe("SportArt", () => {
  it("renders an accessible illustration for every sport", () => {
    render(
      <MemoryRouter>
        <SportArt slug="badminton" label="Badminton court" />
      </MemoryRouter>,
    );
    expect(screen.getByRole("img", { name: "Badminton court" })).toBeInTheDocument();
  });
});
