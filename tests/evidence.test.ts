import { describe, expect, it } from "vitest";
import {
  compareItem,
  disagreements,
  jaccard,
  summarise,
  validLabels,
} from "@/evidence/agreement";
import { evidenceMarkdown, type EvidenceInput } from "@/evidence/export";

const L = (category: string, repeat_signal: string, themes: string[]) => ({
  category,
  repeat_signal,
  themes,
});

describe("agreement metrics", () => {
  it("computes Jaccard overlap", () => {
    expect(jaccard(["T01", "T02"], ["T02", "T03"])).toBeCloseTo(1 / 3, 10);
    expect(jaccard([], [])).toBe(1);
    expect(jaccard(["T01"], ["T01"])).toBe(1);
  });

  it("matches exact fields and the first (top) theme", () => {
    const c = compareItem(
      "a",
      L("ac", "lapsed", ["T08", "T04"]),
      L("ac", "unclear", ["T08"]),
    );
    expect(c).toMatchObject({
      category: true,
      repeat_signal: false,
      top_theme: true,
    });
    expect(c.themes_overlap).toBe(0.5);
  });

  it("summarises by hand-computed rates", () => {
    const cs = [
      compareItem("1", L("ac", "lapsed", ["T01"]), L("ac", "lapsed", ["T01"])),
      compareItem(
        "2",
        L("ac", "lapsed", ["T01"]),
        L("cleaning", "lapsed", ["T02"]),
      ),
      compareItem(
        "3",
        L("ac", "unclear", ["T03"]),
        L("ac", "lapsed", ["T03", "T05"]),
      ),
      compareItem(
        "4",
        L("ac", "unclear", ["T03"]),
        L("ac", "unclear", ["T03"]),
      ),
    ];
    const s = summarise(cs);
    expect(s.n).toBe(4);
    expect(s.category).toBe(0.75);
    expect(s.repeat_signal).toBe(0.75);
    expect(s.top_theme).toBe(0.75);
    expect(s.themes_overlap).toBeCloseTo((1 + 0 + 0.5 + 1) / 4, 10);
  });

  it("lists every disagreement", () => {
    const d = disagreements([
      compareItem(
        "2",
        L("ac", "lapsed", ["T01"]),
        L("cleaning", "lapsed", ["T02"]),
      ),
    ]);
    expect(d.map((x) => x.field)).toEqual([
      "category",
      "top_theme",
      "themes_overlap",
    ]);
  });

  it("returns nulls for an empty set", () => {
    expect(summarise([])).toMatchObject({ n: 0, category: null });
  });

  it("validates admin labels", () => {
    const codes = new Set(["T01", "T02"]);
    expect(validLabels(L("ac", "lapsed", ["T01"]), codes)).toBeNull();
    expect(validLabels(L("nope", "lapsed", ["T01"]), codes)).toMatch(
      /category/,
    );
    expect(validLabels(L("ac", "lapsed", []), codes)).toMatch(/1 to 3/);
    expect(validLabels(L("ac", "lapsed", ["T09"]), codes)).toMatch(
      /unknown theme/,
    );
  });
});

describe("evidenceMarkdown", () => {
  const base: EvidenceInput = {
    generatedAt: "2026-12-03",
    runId: "run1",
    runStatus: "draft",
    promptVersions: { classify: "classify.v1" },
    models: { classify: "openai/gpt-oss-120b" },
    themesVersion: "v1",
    sources: [
      {
        name: "Apple",
        type: "app_store",
        access: "public_feed",
        voice: "customer",
        collected: 406,
        kept: 400,
        excluded: 6,
        analysed: 130,
        verbatim: true,
      },
    ],
    golden: {
      size: 20,
      summary: {
        category: 0.9,
        repeat_signal: 0.8,
        top_theme: 0.6,
        themes_overlap: 0.55,
      },
      failures: [
        {
          itemId: "abcdefgh1234",
          fields: ["top_theme", "themes_overlap"],
          human: "ac / lapsed / T03",
          engine: "ac / lapsed / T01",
          failureType: "focused_on_wrong_part",
          note: "Model ignored support complaint",
          status: "accepted",
          draftedBy: "ai",
        },
      ],
      noteStats: { accepted: 1, edited: 0, pending: 0, none: 0 },
      aiAssist: {
        models: ["openai/gpt-oss-120b", "openai/gpt-oss-20b"],
        promptVersions: ["golden-note.v1"],
      },
    },
    corrections: [
      {
        itemId: "ffffffff1111",
        aiOutput: { repeat_signal: "repeated" },
        correctedOutput: { repeat_signal: "lapsed" },
        reason: "Was a redo",
        date: "2026-12-04",
      },
    ],
    notes: ["Summarised sources are not verbatim."],
  };

  it("contains every required section and the real numbers", () => {
    const md = evidenceMarkdown(base);
    for (const heading of [
      "## 1. Sources and volume analysed",
      "## 2. Method versions",
      "## 3. Golden set",
      "## 4. Places AI output was rejected",
      "## 5. Notes",
    ]) {
      expect(md).toContain(heading);
    }
    expect(md).toContain(
      "Collected 406 items; kept (India) 400; excluded as non-India 6; analysed (classified) 130",
    );
    expect(md).toContain("| Category (exact) | 90% |");
    expect(md).toContain("Model ignored support complaint");
    expect(md).toContain("Was a redo");
    expect(md).toContain("openai/gpt-oss-120b");
    expect(md).toContain("1 accepted unchanged, 0 edited by the admin");
    expect(md).toContain(
      "Failure notes and correction reasons were drafted with AI assistance (model openai/gpt-oss-120b and openai/gpt-oss-20b, prompt golden-note.v1) and reviewed by the admin.",
    );
  });

  it("omits the AI-assistance line when no note was drafted by the model", () => {
    const md = evidenceMarkdown({
      ...base,
      golden: { ...base.golden, aiAssist: null },
    });
    expect(md).not.toContain("drafted with AI assistance");
  });

  it("states when agreement has not been computed", () => {
    expect(
      evidenceMarkdown({
        ...base,
        golden: {
          size: 12,
          summary: null,
          failures: [],
          noteStats: { accepted: 0, edited: 0, pending: 0, none: 0 },
          aiAssist: null,
        },
        corrections: [],
      }),
    ).toContain("Agreement not yet computed");
  });
});
