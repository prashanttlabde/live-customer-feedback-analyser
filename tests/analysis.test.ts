import { describe, expect, it } from "vitest";
import {
  compareReturners,
  cutThemeStats,
  reweightedShare,
  themeStats,
} from "@/analysis/aggregate";
import { rankOpportunities, RANKING_RULE } from "@/analysis/scoring";
import {
  DEFAULT_POPULATION,
  inPopulation,
  ratingBand,
  type ClassifiedItem,
} from "@/analysis/types";
import { wilsonInterval } from "@/analysis/wilson";

let counter = 0;
function item(overrides: Partial<ClassifiedItem> = {}): ClassifiedItem {
  counter += 1;
  return {
    itemId: `i${counter}`,
    source: "Apple",
    rating: 1,
    postedAt: new Date("2026-11-01T00:00:00Z"),
    voice: "customer",
    isDemo: false,
    category: "cleaning",
    city: null,
    householdType: "unknown",
    discoveryChannel: "unknown",
    repeatSignal: "unclear",
    themes: ["T01"],
    sentiment: -1,
    ...overrides,
  };
}

describe("wilsonInterval", () => {
  it("matches hand-computed values", () => {
    const a = wilsonInterval(10, 20)!;
    expect(a.share).toBe(0.5);
    expect(a.low).toBeCloseTo(0.2993, 3);
    expect(a.high).toBeCloseTo(0.7007, 3);
    const b = wilsonInterval(0, 10)!;
    expect(b.low).toBe(0);
    expect(b.high).toBeCloseTo(0.2775, 3);
  });

  it("returns null for impossible inputs", () => {
    expect(wilsonInterval(1, 0)).toBeNull();
    expect(wilsonInterval(5, 4)).toBeNull();
  });
});

describe("population rules", () => {
  it("excludes company voice, demo rows, InstaHelp and off-topic by default", () => {
    expect(inPopulation(item(), DEFAULT_POPULATION)).toBe(true);
    expect(inPopulation(item({ voice: "company" }), DEFAULT_POPULATION)).toBe(
      false,
    );
    expect(inPopulation(item({ isDemo: true }), DEFAULT_POPULATION)).toBe(
      false,
    );
    expect(
      inPopulation(item({ category: "instahelp" }), DEFAULT_POPULATION),
    ).toBe(false);
    expect(inPopulation(item({ themes: ["T17"] }), DEFAULT_POPULATION)).toBe(
      false,
    );
    expect(
      inPopulation(item({ category: "instahelp" }), {
        ...DEFAULT_POPULATION,
        includeInstahelp: true,
      }),
    ).toBe(true);
    expect(
      inPopulation(item({ themes: ["T17"] }), {
        ...DEFAULT_POPULATION,
        includeOffTopic: true,
      }),
    ).toBe(true);
  });

  it("buckets ratings", () => {
    expect([1, 2, 3, 4, 5, null].map(ratingBand)).toEqual([
      "1-2 stars",
      "1-2 stars",
      "3 stars",
      "4-5 stars",
      "4-5 stars",
      "no rating",
    ]);
  });
});

describe("themeStats", () => {
  it("computes counts, shares and intensity, and suppresses small groups", () => {
    const items = [
      item({ themes: ["T01"], sentiment: -2 }),
      item({ themes: ["T01", "T02"], sentiment: 1 }),
      item({ themes: ["T02"], sentiment: 0 }),
      item({ themes: ["T05"], sentiment: 2 }),
    ];
    const [t01, t02] = themeStats(items, ["T01", "T02"], 4);
    expect(t01).toMatchObject({
      k: 2,
      n: 4,
      intensity: 1.5,
      suppressed: false,
    });
    expect(t01.interval?.share).toBe(0.5);
    expect(t02).toMatchObject({ k: 2, intensity: 0.5 });
    const small = themeStats(items, ["T01"], 5)[0];
    expect(small).toMatchObject({
      suppressed: true,
      k: 0,
      interval: null,
      intensity: null,
    });
  });
});

describe("cutThemeStats", () => {
  it("groups by cut, drops excluded items and flags thin groups", () => {
    const items = [
      item({ source: "Apple" }),
      item({ source: "Apple" }),
      item({ source: "Play" }),
      item({ source: "Apple", category: "instahelp" }),
      item({ source: "Apple", voice: "company" }),
    ];
    const result = cutThemeStats(
      items,
      DEFAULT_POPULATION,
      "source",
      ["T01"],
      2,
    );
    expect(result.map((r) => [r.group, r.n, r.suppressed])).toEqual([
      ["Apple", 2, false],
      ["Play", 1, true],
    ]);
    expect(result[1].themes[0].interval).toBeNull();
  });
});

describe("compareReturners", () => {
  it("compares returner and non-returner prevalence and excludes unclear", () => {
    const items = [
      ...Array.from({ length: 10 }, () =>
        item({ repeatSignal: "repeated", themes: ["T15"] }),
      ),
      ...Array.from({ length: 10 }, () =>
        item({ repeatSignal: "lapsed", themes: ["T09"] }),
      ),
      item({ repeatSignal: "unclear" }),
    ];
    const cmp = compareReturners(items, DEFAULT_POPULATION, ["T15", "T09"], 5);
    expect(cmp).toMatchObject({
      returnersN: 10,
      nonReturnersN: 10,
      unclearExcluded: 1,
      suppressed: false,
    });
    const t15 = cmp.rows[0];
    expect(t15.returners.interval?.share).toBe(1);
    expect(t15.nonReturners.interval?.share).toBe(0);
    expect(t15.difference).toBe(1);
    expect(t15.distinguishable).toBe(true);
  });

  it("suppresses when either group is too small", () => {
    const items = [
      item({ repeatSignal: "repeated" }),
      item({ repeatSignal: "lapsed" }),
    ];
    expect(
      compareReturners(items, DEFAULT_POPULATION, ["T01"], 5).suppressed,
    ).toBe(true);
  });
});

describe("reweightedShare", () => {
  it("needs a complete reference distribution", () => {
    expect(
      reweightedShare({ "1-2 stars": 0.5, "4-5 stars": 0.1 }, null),
    ).toBeNull();
    expect(
      reweightedShare(
        { "1-2 stars": 0.5, "4-5 stars": 0.1 },
        { "1-2 stars": 1 },
      ),
    ).toBeNull();
  });

  it("weights band shares by the reference and renormalises", () => {
    const value = reweightedShare(
      { "1-2 stars": 0.5, "4-5 stars": 0.1 },
      { "1-2 stars": 1, "4-5 stars": 3 },
    );
    expect(value).toBeCloseTo(0.5 * 0.25 + 0.1 * 0.75, 10);
  });
});

describe("rankOpportunities", () => {
  const items = [
    ...Array.from({ length: 6 }, () =>
      item({ themes: ["T01"], sentiment: -2 }),
    ),
    ...Array.from({ length: 4 }, () =>
      item({ themes: ["T04"], sentiment: -1 }),
    ),
    ...Array.from({ length: 5 }, () =>
      item({ themes: ["T09"], sentiment: -1 }),
    ),
    ...Array.from({ length: 5 }, () =>
      item({ themes: ["T08"], sentiment: -2 }),
    ),
  ];
  const stats = themeStats(items, ["T01", "T04", "T08", "T09", "T05"], 5);
  const cfg = (
    theme: string,
    c: number | null,
    l: number | null,
    confirmed = true,
  ) => ({
    theme,
    label: theme,
    controllability: c,
    linkToMetric: l,
    rationale: "because",
    confirmedByAdmin: confirmed,
  });

  it("scores prevalence × controllability × link, breaks ties by intensity, and separates out-of-bounds", () => {
    const ranking = rankOpportunities(stats, [
      cfg("T01", 1, 2), // 0.3 * 1 * 2 = 0.6
      cfg("T04", 0, 3), // out of bounds
      cfg("T08", 2, 1), // 0.25 * 2 * 1 = 0.5
      cfg("T09", 2, 1), // 0.25 * 2 * 1 = 0.5, lower intensity than T08
      cfg("T05", 3, 3, false), // not confirmed
    ]);
    expect(ranking.ranked.map((r) => r.theme)).toEqual(["T01", "T08", "T09"]);
    expect(ranking.ranked[0].score).toBeCloseTo(0.6, 10);
    expect(ranking.outOfBounds.map((o) => o.theme)).toEqual(["T04"]);
    expect(ranking.awaitingAdmin).toEqual(["T05"]);
  });

  it("prints the rule", () => {
    expect(RANKING_RULE).toContain(
      "prevalence × controllability × link to metric",
    );
  });
});
