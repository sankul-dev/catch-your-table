import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(p, "utf8");

describe("mobile copies", () => {
  it("has the same place helpers as the website", () => {
    const body = (s: string) => s.slice(s.indexOf("export interface Place"));
    expect(body(read("mobile/src/lib/places.ts"))).toBe(body(read("shared/places.ts")));
  });
  it("ships the same listings", () => {
    const index = JSON.parse(read("listings/data/index.json"));
    expect(JSON.parse(read("mobile/assets/listings/index.json"))).toEqual(index);
    for (const { slug, count } of index.cities) {
      const data = JSON.parse(read(`listings/data/${slug}.json`));
      expect(data.listings).toHaveLength(count);
      expect(JSON.parse(read(`mobile/assets/listings/${slug}.json`))).toEqual(data);
    }
  });
});
