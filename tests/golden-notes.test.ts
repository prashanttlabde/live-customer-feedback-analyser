import { describe, expect, it, vi } from "vitest";
import type { LlmRunner } from "@/lib/llm/runner";
import {
  draftFailureNote,
  draftSchema,
  FAILURE_TYPES,
  noteProblem,
  pickCorrectionCandidates,
  quotedPhrases,
} from "@/evidence/draft";

const REVIEW =
  'The cleaner left early and the kitchen was greasy again. Support never replied to my "refund request" at all.';

describe("draftSchema (strict JSON)", () => {
  it("accepts every allowed failure type with a short note", () => {
    for (const t of FAILURE_TYPES)
      expect(
        draftSchema.safeParse({ failure_type: t, note: "One sentence." })
          .success,
      ).toBe(true);
  });
  it.each([
    ["unknown failure type", { failure_type: "bad_vibes", note: "x" }],
    ["empty note", { failure_type: "unclear", note: "  " }],
    ["missing note", { failure_type: "unclear" }],
    ["note too long", { failure_type: "unclear", note: "x".repeat(701) }],
  ])("rejects %s", (_name, value) => {
    expect(draftSchema.safeParse(value).success).toBe(false);
  });
});

describe("verbatim-quote check on notes", () => {
  it("extracts straight and curly double-quoted phrases only", () => {
    expect(
      quotedPhrases('He said "left early" and “greasy again” but isn\'t sure'),
    ).toEqual(["left early", "greasy again"]);
  });

  it("passes notes that quote the review exactly or quote nothing", () => {
    expect(
      noteProblem(
        'The engine focused on "left early" instead of the support complaint.',
        REVIEW,
      ),
    ).toBeNull();
    expect(
      noteProblem("The text mentions support but not a rebooking.", REVIEW),
    ).toBeNull();
  });

  it("rejects a quoted phrase that is not in the review", () => {
    expect(
      noteProblem('The customer says "terrible service overall".', REVIEW),
    ).toMatch(/not an exact substring/);
  });

  it("rejects a quoted phrase longer than 20 words", () => {
    const long = Array.from({ length: 21 }, (_, i) => `w${i}`).join(" ");
    expect(noteProblem(`See "${long}" here.`, long)).toMatch(
      /longer than 20 words/,
    );
  });
});

function fakeRunner(replies: unknown[]): { runner: LlmRunner; calls: number } {
  const state = { calls: 0 };
  const runner = {
    run: vi.fn(async () => {
      const content = JSON.stringify(
        replies[Math.min(state.calls, replies.length - 1)],
      );
      state.calls += 1;
      return { content, promptTokens: 10, completionTokens: 5 };
    }),
  } as unknown as LlmRunner;
  return Object.defineProperty({ runner }, "calls", {
    get: () => state.calls,
  }) as { runner: LlmRunner; calls: number };
}

const input = {
  reviewText: REVIEW,
  human: { category: "cleaning", repeat_signal: "lapsed", themes: ["T03"] },
  engine: {
    category: "cleaning",
    repeat_signal: "unclear",
    themes: ["T01"],
    reasoning: "Praises quality",
    evidenceQuote: "kitchen was greasy again",
  },
  mismatchedFields: ["repeat_signal", "top_theme"] as (
    "repeat_signal" | "top_theme"
  )[],
};

describe("draftFailureNote", () => {
  it("accepts a grounded draft on the first try", async () => {
    const f = fakeRunner([
      {
        failure_type: "focused_on_wrong_part",
        note: 'It focused on "kitchen was greasy again", not the support complaint.',
      },
    ]);
    const out = await draftFailureNote(f.runner, "m", input);
    expect(out.grounded).toBe(true);
    expect(out.draft.failure_type).toBe("focused_on_wrong_part");
    expect(f.calls).toBe(1);
  });

  it("retries once when a quote is not verbatim, then accepts the corrected draft", async () => {
    const f = fakeRunner([
      {
        failure_type: "over_inference",
        note: 'It assumed "they will never book again".',
      },
      {
        failure_type: "over_inference",
        note: "It inferred a lapse the text does not state.",
      },
    ]);
    const out = await draftFailureNote(f.runner, "m", input);
    expect(out.grounded).toBe(true);
    expect(f.calls).toBe(2);
  });

  it("falls back to an explicit unclear draft after the retry also fails", async () => {
    const bad = {
      failure_type: "over_inference",
      note: 'It assumed "invented phrase here".',
    };
    const f = fakeRunner([bad, bad]);
    const out = await draftFailureNote(f.runner, "m", input);
    expect(out.grounded).toBe(false);
    expect(out.draft.failure_type).toBe("unclear");
    expect(f.calls).toBe(2);
  });
});

describe("pickCorrectionCandidates", () => {
  const note = (failureType: string) => ({
    failureType,
    note: "n",
    status: "pending",
  });
  const items = [
    {
      itemId: "a",
      fields: ["category"] as const,
      note: note("ambiguous_text"),
    },
    {
      itemId: "b",
      fields: ["repeat_signal", "top_theme"] as const,
      note: note("over_inference"),
    },
    {
      itemId: "c",
      fields: ["top_theme"] as const,
      note: note("focused_on_wrong_part"),
    },
    {
      itemId: "d",
      fields: ["category", "top_theme", "repeat_signal"] as const,
      note: note("human_label_likely_wrong"),
    },
    { itemId: "e", fields: ["top_theme"] as const, note: null },
    { itemId: "f", fields: ["top_theme"] as const, note: note("taxonomy_gap") },
  ].map((i) => ({ ...i, fields: [...i.fields] }));

  it("prefers over-inference and wrong-focus, never suggests likely-wrong human labels or items without notes", () => {
    const picks = pickCorrectionCandidates(items, 3);
    expect(picks.map((p) => p.itemId)).toEqual(["b", "c", "f"]);
  });

  it("returns fewer than three when few are instructive", () => {
    expect(
      pickCorrectionCandidates(items.slice(0, 1), 3).map((p) => p.itemId),
    ).toEqual(["a"]);
    expect(pickCorrectionCandidates([], 3)).toEqual([]);
  });
});
