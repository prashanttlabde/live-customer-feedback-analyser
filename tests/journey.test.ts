import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  applyJourneyFilters,
  crossTab,
  repeatGroup,
  stepSummary,
  type JourneyFilters,
  type TaggedItem,
} from "@/journey/analysis";
import { validateJourneyEntry } from "@/journey/schema";
import { STEPS } from "@/journey/steps";

let n = 0;
const tag = (o: Partial<TaggedItem> = {}): TaggedItem => {
  n += 1;
  return {
    itemId: `i${n}`,
    source: "Apple",
    rating: 1,
    postedAt: new Date("2026-11-01"),
    category: "ac",
    city: null,
    householdType: "unknown",
    repeatSignal: "unclear",
    themes: ["T01"],
    primaryStep: "S09",
    secondarySteps: [],
    experience: "pain",
    userStageHint: "unknown",
    sentiment: -1,
    evidenceQuote: "q",
    confidence: 3,
    ...o,
  };
};
const noFilters: JourneyFilters = {
  source: null,
  band: null,
  category: null,
  city: null,
  household: null,
  stage: null,
  from: null,
  to: null,
  lens: "all",
};

describe("journey steps", () => {
  it("defines the 14 steps with the brief's metric phases", () => {
    expect(STEPS).toHaveLength(14);
    expect(STEPS.map((s) => s.code)).toEqual(
      Array.from(
        { length: 14 },
        (_, i) => `S${String(i + 1).padStart(2, "0")}`,
      ),
    );
    expect(STEPS.find((s) => s.code === "S12")?.metricPhase).toBe(
      "post_service_and_return",
    );
    expect(STEPS.find((s) => s.code === "S13")?.metricPhase).toBe(
      "cross_cutting",
    );
    expect(STEPS.find((s) => s.code === "S14")?.metricPhase).toBe(
      "post_service_and_return",
    );
    expect(STEPS.filter((s) => s.metricPhase === "acquisition")).toHaveLength(
      4,
    );
  });
});

describe("validateJourneyEntry", () => {
  const good = {
    n: 1,
    primary_step: "S09",
    secondary_steps: ["S10"],
    experience: "pain",
    user_stage_hint: "unknown",
    sentiment: -1,
    evidence_quote: "left early",
    evidence_quote_en: null,
    confidence: 4,
    reasoning: "Complaint about work.",
  };
  it("accepts a valid entry whose quote is verbatim", () => {
    expect(validateJourneyEntry(good, "The cleaner left early today").ok).toBe(
      true,
    );
  });
  it.each([
    ["unknown step", { ...good, primary_step: "S99" }],
    [
      "three secondary steps",
      { ...good, secondary_steps: ["S01", "S02", "S03"] },
    ],
    ["bad experience", { ...good, experience: "angry" }],
    ["sentiment out of range", { ...good, sentiment: 5 }],
  ])("rejects %s", (_name, entry) => {
    expect(validateJourneyEntry(entry, "The cleaner left early today").ok).toBe(
      false,
    );
  });
  it("rejects a quote that is not in the item text and accepts unassigned", () => {
    expect(
      validateJourneyEntry(
        { ...good, evidence_quote: "made up words" },
        "The cleaner left early today",
      ).ok,
    ).toBe(false);
    expect(
      validateJourneyEntry(
        { ...good, primary_step: "unassigned", secondary_steps: [] },
        "The cleaner left early today",
      ).ok,
    ).toBe(true);
  });
});

describe("stepSummary", () => {
  const data = [
    ...Array.from({ length: 10 }, () =>
      tag({ primaryStep: "S09", experience: "pain", sentiment: -2 }),
    ),
    ...Array.from({ length: 5 }, () =>
      tag({ primaryStep: "S14", experience: "delight", sentiment: 2 }),
    ),
    ...Array.from({ length: 5 }, () => tag({ primaryStep: "unassigned" })),
  ];
  it("excludes unassigned from step counts and reports it separately", () => {
    const s = stepSummary(data, 5, "all");
    expect(s.assigned).toBe(15);
    expect(s.unassigned).toBe(5);
    expect(s.steps.find((x) => x.step === "S09")).toMatchObject({
      n: 10,
      meanSentiment: -2,
      experience: { pain: 10 },
    });
    expect(s.steps.find((x) => x.step === "S09")?.share?.share).toBeCloseTo(
      10 / 15,
      10,
    );
  });
  it("suppresses steps below the minimum n and applies the metric lens", () => {
    const s = stepSummary(data, 8, "post");
    expect(s.steps.map((x) => x.step)).toEqual(["S12", "S14"]);
    expect(s.steps.find((x) => x.step === "S14")).toMatchObject({
      n: 5,
      suppressed: true,
      share: null,
    });
  });
});

describe("crossTab and filters", () => {
  const data = [
    ...Array.from({ length: 6 }, () =>
      tag({ source: "Apple", primaryStep: "S09" }),
    ),
    ...Array.from({ length: 2 }, () =>
      tag({ source: "Play", primaryStep: "S09" }),
    ),
  ];
  it("shows insufficient data for thin groups", () => {
    const t = crossTab(data, "all", (x) => [x.source], 5);
    expect(t.columns.map((c) => [c.key, c.total, c.suppressed])).toEqual([
      ["Apple", 6, false],
      ["Play", 2, true],
    ]);
    expect(t.rows.find((r) => r.step === "S09")?.cells).toEqual([6, null]);
  });
  it("groups returners and non-returners and drops unclear", () => {
    expect(repeatGroup(tag({ repeatSignal: "repeated" }))).toEqual([
      "returners",
    ]);
    expect(repeatGroup(tag({ repeatSignal: "lapsed" }))).toEqual([
      "non-returners",
    ]);
    expect(repeatGroup(tag({ repeatSignal: "unclear" }))).toEqual([]);
  });
  it("filters by source and date", () => {
    expect(
      applyJourneyFilters(data, { ...noFilters, source: "Play" }),
    ).toHaveLength(2);
    expect(
      applyJourneyFilters(data, { ...noFilters, from: "2027-01-01" }),
    ).toHaveLength(0);
  });
});

describe("module isolation", () => {
  const files = (dir: string): string[] =>
    readdirSync(dir).flatMap((f) => {
      const p = join(dir, f);
      return statSync(p).isDirectory()
        ? files(p)
        : /\.(ts|tsx)$/.test(f)
          ? [p]
          : [];
    });
  const ALLOWED_CONSUMERS = [
    "src/app/(workspace)/journey/page.tsx",
    "src/app/(workspace)/checks/page.tsx",
    "src/app/(workspace)/downloads/page.tsx",
    "src/app/api/journey-downloads/[file]/route.ts",
  ];

  it("only the journey pages, downloads and a checks list import the journey module", () => {
    const offenders = files("src")
      .filter(
        (f) =>
          !f.startsWith("src/journey/") &&
          !f.startsWith("src/db/journey-schema") &&
          !ALLOWED_CONSUMERS.includes(f),
      )
      .filter((f) =>
        /@\/journey\/|journey-schema/.test(readFileSync(f, "utf8")),
      );
    expect(offenders).toEqual([]);
  });

  it("the main schema and pipeline never reference the journey tables", () => {
    for (const f of [
      "src/db/schema.ts",
      "src/pipeline/classify.ts",
      "src/pipeline/aggregate.ts",
      "src/checks/run-checks.ts",
      "src/export/datasets.ts",
    ]) {
      expect(readFileSync(f, "utf8")).not.toMatch(
        /journey_(runs|tags)|journeyRuns|journeyTags|@\/journey\//,
      );
    }
  });

  it("the journey module writes only to its own tables", () => {
    for (const f of files("src/journey")) {
      const src = readFileSync(f, "utf8");
      for (const m of src.matchAll(/\.(insert|update|delete)\(\s*(\w+)/g)) {
        expect(["journeyTags", "journeyRuns"]).toContain(m[2]);
      }
    }
  });
});
