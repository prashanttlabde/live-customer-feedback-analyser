import { describe, expect, it } from "vitest";
import { applyFilters, distinct, parseFilters } from "@/analysis/filters";
import type { LoadedClassification } from "@/analysis/load";

const base = (o: Partial<LoadedClassification>): LoadedClassification => ({
  itemId: "x",
  source: "Apple",
  rating: 1,
  postedAt: new Date("2026-11-10"),
  voice: "customer",
  isDemo: false,
  category: "ac",
  city: null,
  householdType: "unknown",
  discoveryChannel: "unknown",
  repeatSignal: "unclear",
  themes: ["T01"],
  sentiment: -1,
  evidenceQuote: "q",
  unmetNeed: null,
  nothingWentWrongButNoRebook: false,
  isDemandSidePost: false,
  confidence: 3,
  text: "t",
  postServiceExpectation: null,
  needTrigger: null,
  alternativesUsed: [],
  reasonInOwnWords: null,
  ...o,
});

describe("parseFilters", () => {
  it("accepts valid values and drops invalid ones", () => {
    const f = parseFilters({
      themes: ["T01", "bad", "T05"],
      source: "Apple",
      from: "2026-01-01",
      to: "nonsense",
      instahelp: "1",
    });
    expect(f.themes).toEqual(["T01", "T05"]);
    expect(f.source).toBe("Apple");
    expect(f.from).toBe("2026-01-01");
    expect(f.to).toBeNull();
    expect(f.includeInstahelp).toBe(true);
  });
  it("treats empty strings as unset", () => {
    expect(parseFilters({ source: "  ", category: "" }).source).toBeNull();
  });
});

describe("applyFilters", () => {
  const items = [
    base({ itemId: "1" }),
    base({
      itemId: "2",
      source: "Play",
      rating: 5,
      category: "cleaning",
      city: "Pune",
    }),
    base({
      itemId: "3",
      rating: 3,
      postedAt: new Date("2025-01-01"),
      repeatSignal: "lapsed",
    }),
    base({ itemId: "4", postedAt: null }),
  ];
  const f = (raw: Record<string, string>) =>
    applyFilters(items, parseFilters(raw)).map((i) => i.itemId);

  it("filters by source, band, category, city and repeat signal", () => {
    expect(f({ source: "Play" })).toEqual(["2"]);
    expect(f({ band: "4-5 stars" })).toEqual(["2"]);
    expect(f({ category: "cleaning" })).toEqual(["2"]);
    expect(f({ city: "Pune" })).toEqual(["2"]);
    expect(f({ repeat: "lapsed" })).toEqual(["3"]);
  });

  it("filters by date range and drops undated items when a range is set", () => {
    expect(f({ from: "2026-01-01" })).toEqual(["1", "2"]);
    expect(f({ to: "2025-12-31" })).toEqual(["3"]);
    expect(f({})).toEqual(["1", "2", "3", "4"]);
  });

  it("lists distinct values", () => {
    expect(distinct(items, (i) => i.source)).toEqual(["Apple", "Play"]);
  });
});
