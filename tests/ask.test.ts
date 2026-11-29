import { describe, expect, it } from "vitest";
import type { LlmProvider } from "@/lib/llm/types";
import {
  answerQuestion,
  composeFallback,
  numbersAreGrounded,
  queryTerms,
  themeCounts,
  type Evidence,
} from "@/pipeline/ask";
import { loadThemes } from "@/lib/themes";

const themes = loadThemes();
const ev = (n: number, t: string[]): Evidence => ({
  label: `E${n}`,
  itemId: `id${n}`,
  source: "Apple",
  publicUrl: null,
  quote: `quote number ${n}`,
  themes: t,
  sentiment: -1,
});
const evidence = [ev(1, ["T03"]), ev(2, ["T03", "T01"]), ev(3, ["T09"])];
const provider = (content: unknown): LlmProvider => ({
  complete: async () => ({
    content: JSON.stringify(content),
    promptTokens: 10,
    completionTokens: 5,
  }),
});

describe("queryTerms", () => {
  it("keeps content words and drops stop words", () => {
    expect(queryTerms("Why do customers stop booking again?")).toEqual([
      "customers",
      "stop",
      "booking",
      "again",
    ]);
  });
  it("returns nothing for stop-word-only questions", () => {
    expect(queryTerms("what is it?")).toEqual([]);
  });
});

describe("answerQuestion", () => {
  it("refuses without calling the model when evidence is thin", async () => {
    const result = await answerQuestion(
      provider({}),
      "m",
      "anything",
      evidence.slice(0, 2),
      themes,
    );
    expect(result.sufficient).toBe(false);
    expect(result.tokens).toBe(0);
    expect(result.evidence).toEqual([]);
  });

  it("accepts a grounded, cited answer", async () => {
    const result = await answerQuestion(
      provider({
        answer: "Support access came up in 2 of 3 posts [E1][E2].",
        enough_evidence: true,
      }),
      "m",
      "support problems",
      evidence,
      themes,
    );
    expect(result.composedByCode).toBe(false);
    expect(result.answer).toContain("[E1]");
  });

  it.each([
    [
      "an invented number",
      {
        answer: "About 87 percent of posts mention support [E1].",
        enough_evidence: true,
      },
    ],
    [
      "an unknown citation",
      { answer: "Support is hard to reach [E9].", enough_evidence: true },
    ],
    [
      "no citation",
      { answer: "Support is hard to reach.", enough_evidence: true },
    ],
  ])("falls back to a code-composed answer for %s", async (_name, content) => {
    const result = await answerQuestion(
      provider(content),
      "m",
      "support problems",
      evidence,
      themes,
    );
    expect(result.composedByCode).toBe(true);
    expect(result.answer).toBe(
      composeFallback(
        "support problems",
        evidence,
        themeCounts(evidence, themes),
      ),
    );
  });
});

describe("numbersAreGrounded", () => {
  it("allows only numbers present in the facts", () => {
    const allowed = new Set(["3", "2"]);
    expect(numbersAreGrounded("2 of 3 posts", allowed)).toBe(true);
    expect(numbersAreGrounded("41 posts", allowed)).toBe(false);
  });
});
