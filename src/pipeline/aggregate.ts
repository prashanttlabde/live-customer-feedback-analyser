import { eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { aggregates, opportunityConfig } from "@/db/schema";
import {
  compareReturners,
  cutThemeStats,
  themeStats,
  type CutKey,
} from "@/analysis/aggregate";
import type { LoadedClassification } from "@/analysis/load";
import {
  rankOpportunities,
  RANKING_RULE,
  type ThemeConfig,
} from "@/analysis/scoring";
import {
  DEFAULT_POPULATION,
  inPopulation,
  ratingBand,
  type Population,
} from "@/analysis/types";
import { candidateThemes } from "@/analysis/unmet";
import type { ThemeFile } from "@/lib/themes";

const CUTS: CutKey[] = [
  "source",
  "ratingBand",
  "category",
  "city",
  "householdType",
  "discoveryChannel",
  "month",
];

/** Claude's starting proposals for the author to review; AI proposes, the author confirms or overrides. */
export const PROPOSED_CONFIG: Record<
  string,
  { c: number; l: number; why: string }
> = {
  T01: {
    c: 1,
    l: 2,
    why: "Quality is mostly delivery, but scope and expectation setting are customer-side levers.",
  },
  T02: {
    c: 1,
    l: 2,
    why: "Fixing conduct is professional management (forbidden); only ETA visibility and easy rescheduling are customer-side.",
  },
  T03: {
    c: 3,
    l: 2,
    why: "Self-serve resolution and visible contact options are customer-side.",
  },
  T04: {
    c: 0,
    l: 2,
    why: "Needs a pricing lever, which is out of bounds. Shown as evidence only.",
  },
  T05: {
    c: 3,
    l: 3,
    why: "Knowing when to rebook is the core of the metric and fully customer-side.",
  },
  T06: {
    c: 3,
    l: 3,
    why: "Awareness of other services is customer-side guidance.",
  },
  T07: {
    c: 2,
    l: 3,
    why: "Rebooking the same professional is customer-side, limited by availability.",
  },
  T08: {
    c: 2,
    l: 3,
    why: "Leakage to direct contact is a direct rebooking loss; partly addressable from the customer side.",
  },
  T09: { c: 3, l: 3, why: "Rebooking friction is entirely product flow." },
  T10: {
    c: 3,
    l: 2,
    why: "Aftercare and follow-up are customer-side communication.",
  },
  T11: {
    c: 2,
    l: 2,
    why: "Transparency and proof of work are customer-side; underlying conduct is not.",
  },
  T12: {
    c: 1,
    l: 2,
    why: "Competitor pull is mostly price and supply; customer-side influence is limited.",
  },
  T13: {
    c: 2,
    l: 2,
    why: "Shared-decision flows can be supported from the customer side.",
  },
  T14: {
    c: 1,
    l: 1,
    why: "Frequency is naturally low; only timing reminders can help.",
  },
  T15: {
    c: 2,
    l: 3,
    why: "Reinforcing what makes customers return is customer-side.",
  },
  T16: { c: 1, l: 1, why: "Residual theme; low confidence in any lever." },
};

export async function ensureOpportunityConfig(
  db: Db,
  themes: ThemeFile,
): Promise<ThemeConfig[]> {
  const existing = await db.select().from(opportunityConfig);
  const have = new Set(existing.map((r) => r.themeCode));
  for (const t of themes.themes) {
    const p = PROPOSED_CONFIG[t.code];
    if (!p || have.has(t.code)) continue;
    await db.insert(opportunityConfig).values({
      themeCode: t.code,
      controllability: p.c,
      linkToMetric: p.l,
      rationale: `[Claude proposal, author to review] ${p.why}`,
      confirmedByAdmin: true,
      aiProposed: p,
    });
  }
  const rows = await db.select().from(opportunityConfig);
  const label = new Map(themes.themes.map((t) => [t.code, t.label]));
  return rows.map((r) => ({
    theme: r.themeCode,
    label: label.get(r.themeCode) ?? r.themeCode,
    controllability: r.controllability,
    linkToMetric: r.linkToMetric,
    rationale: r.rationale,
    confirmedByAdmin: r.confirmedByAdmin,
  }));
}

type View = {
  key: string;
  filters: Record<string, unknown>;
  payload: unknown;
  n: number;
};

export function buildViews(
  data: LoadedClassification[],
  themes: ThemeFile,
  configs: ThemeConfig[],
  minN: number,
): View[] {
  const codes = themes.themes.map((t) => t.code);
  const views: View[] = [];
  const variants: [string, Population][] = [
    ["default", DEFAULT_POPULATION],
    ["incl_instahelp", { ...DEFAULT_POPULATION, includeInstahelp: true }],
    ["incl_offtopic", { ...DEFAULT_POPULATION, includeOffTopic: true }],
  ];

  for (const [name, population] of variants) {
    const pop = data.filter((i) => inPopulation(i, population));
    views.push({
      key: `theme_stats:${name}`,
      filters: { population },
      payload: themeStats(pop, codes, minN),
      n: pop.length,
    });
    for (const cut of CUTS) {
      views.push({
        key: `cut:${cut}:${name}`,
        filters: { population, cut },
        payload: cutThemeStats(data, population, cut, codes, minN),
        n: pop.length,
      });
    }
    views.push({
      key: `returners:${name}`,
      filters: { population },
      payload: compareReturners(data, population, codes, minN),
      n: pop.length,
    });
  }

  const pop = data.filter((i) => inPopulation(i, DEFAULT_POPULATION));
  const stats = themeStats(pop, codes, minN);
  views.push({
    key: "ranking:default",
    filters: { rule: RANKING_RULE },
    payload: rankOpportunities(stats, configs),
    n: pop.length,
  });

  const customer = data.filter((i) => i.voice === "customer");
  const ratingMix: Record<string, number> = {};
  for (const i of pop)
    ratingMix[ratingBand(i.rating)] =
      (ratingMix[ratingBand(i.rating)] ?? 0) + 1;
  views.push({
    key: "bias:summary",
    filters: {},
    payload: {
      ratingMix,
      customerClassified: customer.length,
      excludedOffTopicOrInstahelp: customer.length - pop.length,
      nothingWentWrongButNoRebook: pop.filter(
        (i) => i.nothingWentWrongButNoRebook,
      ).length,
      demandSidePosts: pop.filter((i) => i.isDemandSidePost).length,
    },
    n: pop.length,
  });

  const unmet = pop
    .map((i) => i.unmetNeed)
    .filter((s): s is string => Boolean(s && s.trim()));
  views.push({
    key: "unmet:candidates",
    filters: {},
    payload: {
      phrases: unmet.length,
      candidates: candidateThemes(unmet, 3).slice(0, 25),
    },
    n: unmet.length,
  });
  return views;
}

/** Recomputes every view for a run. Idempotent: existing snapshots for the run are replaced. */
export async function writeAggregates(
  db: Db,
  runId: string,
  views: View[],
): Promise<number> {
  await db.delete(aggregates).where(eq(aggregates.runId, runId));
  for (const v of views) {
    await db
      .insert(aggregates)
      .values({
        runId,
        viewKey: v.key,
        filters: v.filters,
        payload: v.payload as object,
        n: v.n,
      });
  }
  return views.length;
}
