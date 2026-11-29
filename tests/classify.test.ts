import { describe, expect, it } from "vitest";
import { validateBatch } from "@/pipeline/classify";
import {
  classificationSchema,
  nearestVerbatimSpan,
  quoteIsVerbatim,
  semanticProblem,
  type Classification,
} from "@/schemas/classification";

const THEMES = new Set(["T01", "T02", "T05"]);

const base: Classification = {
  category: "cleaning",
  journey_stage: "post_service",
  repeat_signal: "unclear",
  themes: ["T01"],
  post_service_expectation: null,
  need_trigger: null,
  alternatives_used: ["none_mentioned"],
  reason_in_own_words: null,
  unmet_need: null,
  rebooking_was_redo_or_refund: null,
  nothing_went_wrong_but_no_rebook: false,
  is_demand_side_post: false,
  city: null,
  household_type: "unknown",
  discovery_channel: "unknown",
  sentiment: -1,
  evidence_quote: "left the kitchen greasy",
  evidence_quote_en: null,
  reasoning: "Complains about the cleaning quality.",
  confidence: 4,
};

const TEXT =
  "The cleaner came on time but left the kitchen greasy and did not finish the balcony.";

describe("classificationSchema", () => {
  it("accepts a valid classification", () => {
    expect(classificationSchema.safeParse(base).success).toBe(true);
  });

  it.each([
    ["bad enum", { ...base, category: "gardening" }],
    ["sentiment out of range", { ...base, sentiment: 3 }],
    ["too many themes", { ...base, themes: ["T01", "T02", "T05", "T01"] }],
    [
      "quote over 20 words",
      { ...base, evidence_quote: Array(21).fill("word").join(" ") },
    ],
    ["confidence out of range", { ...base, confidence: 0 }],
    ["missing field", { ...base, reasoning: undefined }],
  ])("rejects %s", (_name, value) => {
    expect(classificationSchema.safeParse(value).success).toBe(false);
  });
});

describe("quote checks", () => {
  it("accepts exact substrings and whitespace differences only", () => {
    expect(quoteIsVerbatim("left the kitchen greasy", TEXT)).toBe(true);
    expect(quoteIsVerbatim("left  the\nkitchen greasy", TEXT)).toBe(true);
    expect(quoteIsVerbatim("left the kitchen dirty", TEXT)).toBe(false);
  });

  it("snaps a paraphrased quote to the nearest verbatim span", () => {
    const span = nearestVerbatimSpan("kitchen was left greasy", TEXT);
    expect(span).not.toBeNull();
    expect(TEXT.includes(span as string)).toBe(true);
    expect(span).toContain("kitchen greasy");
  });

  it("refuses to snap when the text does not support the quote", () => {
    expect(
      nearestVerbatimSpan("asked me to join a zoom call", TEXT),
    ).toBeNull();
  });
});

describe("semanticProblem", () => {
  it("flags non-verbatim quotes, unknown themes and redo-as-repeat", () => {
    expect(semanticProblem(base, TEXT, THEMES)).toBeNull();
    expect(
      semanticProblem(
        { ...base, evidence_quote: "nothing like this" },
        TEXT,
        THEMES,
      ),
    ).toMatch(/substring/);
    expect(semanticProblem({ ...base, themes: ["T99"] }, TEXT, THEMES)).toMatch(
      /T99/,
    );
    expect(
      semanticProblem(
        {
          ...base,
          rebooking_was_redo_or_refund: true,
          repeat_signal: "repeated",
        },
        TEXT,
        THEMES,
      ),
    ).toMatch(/not a repeat/);
  });
});

describe("validateBatch", () => {
  const batch = [
    { id: "a", source: "s", text: TEXT },
    { id: "b", source: "s", text: "Second item text goes here for the test." },
  ];

  it("marks valid, invalid and missing items independently", () => {
    const content = JSON.stringify({
      items: [
        { n: 1, ...base, evidence_quote: "kitchen was left greasy" },
        { n: 5, ...base },
      ],
    });
    const out = validateBatch(content, batch, THEMES);
    expect(out[0].ok).toBe(true);
    if (out[0].ok)
      expect(TEXT.includes(out[0].value.evidence_quote)).toBe(true);
    expect(out[1]).toEqual({
      ok: false,
      problem: "item missing from the response",
    });
  });

  it("fails every item on invalid JSON", () => {
    const out = validateBatch("not json", batch, THEMES);
    expect(out.every((o) => !o.ok)).toBe(true);
  });
});

describe("clampQuoteFields", () => {
  it("cuts over-long quotes to a verbatim prefix so they pass validation", async () => {
    const { clampQuoteFields } = await import("@/schemas/classification");
    const long = Array.from({ length: 30 }, (_, i) => `w${i}`).join(" ");
    const clamped = clampQuoteFields({
      ...base,
      evidence_quote: long,
    }) as Classification;
    expect(clamped.evidence_quote.split(" ")).toHaveLength(20);
    expect(long.startsWith(clamped.evidence_quote)).toBe(true);
    expect(classificationSchema.safeParse(clamped).success).toBe(true);
  });
});
