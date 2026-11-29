import { describe, expect, it } from "vitest";
import type { LoadedClassification } from "@/analysis/load";
import { loadThemes } from "@/lib/themes";
import {
  buildFactPack,
  confidenceFor,
  factPackText,
  pickQuotes,
} from "@/pipeline/factpacks";
import { composeFromFacts } from "@/pipeline/synthesize";

const themes = loadThemes();
let n = 0;
function item(o: Partial<LoadedClassification> = {}): LoadedClassification {
  n += 1;
  return {
    itemId: `i${n}`,
    source: "Apple",
    rating: 1,
    postedAt: new Date("2026-11-01"),
    voice: "customer",
    isDemo: false,
    category: "cleaning",
    city: null,
    householdType: "unknown",
    discoveryChannel: "unknown",
    repeatSignal: "unclear",
    themes: ["T01"],
    sentiment: -1,
    evidenceQuote: "the cleaner left early",
    unmetNeed: null,
    nothingWentWrongButNoRebook: false,
    isDemandSidePost: false,
    confidence: 4,
    text: "Honestly the cleaner left early and the kitchen was greasy again",
    postServiceExpectation: null,
    needTrigger: null,
    alternativesUsed: ["none_mentioned"],
    reasonInOwnWords: null,
    ...o,
  };
}

describe("pickQuotes", () => {
  it("returns only verbatim quotes, at most two per source", () => {
    const items = [
      item({ itemId: "a" }),
      item({ itemId: "b" }),
      item({ itemId: "c" }),
      item({ itemId: "d", source: "Play" }),
      item({ itemId: "e", evidenceQuote: "invented words not in text" }),
    ];
    const quotes = pickQuotes(items, 5);
    expect(quotes.map((q) => q.itemId)).toEqual(["a", "b", "d"]);
    for (const q of quotes) {
      const src = items.find((i) => i.itemId === q.itemId)!;
      expect(src.text.includes(q.quote)).toBe(true);
    }
  });
});

describe("confidenceFor", () => {
  const verbatim = Array.from({ length: 10 }, () => item({ rating: 4 }));
  it("scales with relevant n and drops one level for skewed or summarised samples", () => {
    expect(confidenceFor(10, verbatim)).toBe("low");
    expect(confidenceFor(60, verbatim)).toBe("medium");
    expect(confidenceFor(200, verbatim)).toBe("high");
    const skewed = Array.from({ length: 10 }, () => item({ rating: 1 }));
    expect(confidenceFor(200, skewed)).toBe("medium");
    const summarised = Array.from({ length: 10 }, () =>
      item({ source: "Reddit (summarised, not verbatim)", rating: 4 }),
    );
    expect(confidenceFor(200, summarised)).toBe("medium");
  });
});

describe("buildFactPack", () => {
  const data = [
    ...Array.from({ length: 20 }, () =>
      item({ postServiceExpectation: "wants proof of work photos" }),
    ),
    ...Array.from({ length: 20 }, () =>
      item({
        postServiceExpectation: null,
        repeatSignal: "lapsed",
        themes: ["T09"],
      }),
    ),
    ...Array.from({ length: 20 }, () =>
      item({
        repeatSignal: "repeated",
        themes: ["T15"],
        alternativesUsed: ["local_provider"],
      }),
    ),
    item({ voice: "company", postServiceExpectation: "company claim" }),
    item({ isDemo: true }),
    item({ themes: ["T17"], postServiceExpectation: "ignored off topic" }),
  ];

  it("Q1 counts expectations among the analysis population only", () => {
    const pack = buildFactPack(1, data, themes, 15);
    expect(pack.stats[0]).toMatchObject({ k: 20, n: 60 });
    expect(pack.relevantN).toBe(20);
    expect(pack.extra[0]).toContain("20 times");
  });

  it("Q6 compares returners and non-returners and reports the excluded group", () => {
    const pack = buildFactPack(6, data, themes, 15);
    expect(pack.extra[0]).toContain("Returners n=20, non-returners n=20");
    expect(pack.stats.length).toBeGreaterThan(0);
  });

  it("suppresses numbers below the minimum n", () => {
    const pack = buildFactPack(1, data.slice(0, 5), themes, 15);
    expect(pack.stats[0].share).toBeNull();
    expect(factPackText(pack)).toContain("insufficient data");
    expect(composeFromFacts(pack)).toContain("Insufficient data");
  });

  it("covers all eight questions without throwing", () => {
    for (let q = 1; q <= 8; q += 1)
      expect(buildFactPack(q, data, themes, 15).questionNo).toBe(q);
  });
});

describe("factPackText share formatting", () => {
  it("never rounds a non-zero small share down to 0%", () => {
    const pack = {
      questionNo: 5,
      stats: [
        {
          label: "Alternative mentioned: local_provider",
          k: 1,
          n: 214,
          share: 1 / 214,
          low: 0.0008,
          high: 0.026,
        },
      ],
      extra: [],
      quotes: [],
      limitations: [],
      confidence: "low" as const,
      relevantN: 1,
    };
    const text = factPackText(pack);
    expect(text).toContain("1 of 214 items = 0.5%");
    expect(text).not.toContain("= 0%");
  });
});
