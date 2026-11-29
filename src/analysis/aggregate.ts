import { wilsonInterval, type Interval } from "./wilson";
import {
  inPopulation,
  ratingBand,
  type ClassifiedItem,
  type Population,
} from "./types";

export type ThemeStat = {
  theme: string;
  k: number;
  n: number;
  interval: Interval | null;
  /** Mean absolute sentiment of items carrying the theme (intensity), or null with no items. */
  intensity: number | null;
  suppressed: boolean;
};

const mean = (xs: number[]) =>
  xs.length === 0 ? null : xs.reduce((a, b) => a + b, 0) / xs.length;

/** Prevalence and intensity per theme over `items`. Below `minN`, numbers are suppressed. */
export function themeStats(
  items: ClassifiedItem[],
  themeCodes: readonly string[],
  minN: number,
): ThemeStat[] {
  const n = items.length;
  return themeCodes.map((theme) => {
    const carrying = items.filter((i) => i.themes.includes(theme));
    const suppressed = n < minN;
    return {
      theme,
      k: suppressed ? 0 : carrying.length,
      n,
      interval: suppressed ? null : wilsonInterval(carrying.length, n),
      intensity: suppressed
        ? null
        : mean(carrying.map((i) => Math.abs(i.sentiment))),
      suppressed,
    };
  });
}

export type CutKey =
  | "source"
  | "ratingBand"
  | "category"
  | "city"
  | "householdType"
  | "discoveryChannel"
  | "month";

export function cutValue(item: ClassifiedItem, cut: CutKey): string {
  switch (cut) {
    case "source":
      return item.source;
    case "ratingBand":
      return ratingBand(item.rating);
    case "category":
      return item.category;
    case "city":
      return item.city ?? "unknown";
    case "householdType":
      return item.householdType;
    case "discoveryChannel":
      return item.discoveryChannel;
    case "month":
      return item.postedAt
        ? item.postedAt.toISOString().slice(0, 7)
        : "unknown";
  }
}

export type CutResult = {
  group: string;
  n: number;
  suppressed: boolean;
  themes: ThemeStat[];
};

/** Theme prevalence within each group of a cut; groups under `minN` show "insufficient data". */
export function cutThemeStats(
  all: ClassifiedItem[],
  population: Population,
  cut: CutKey,
  themeCodes: readonly string[],
  minN: number,
): CutResult[] {
  const items = all.filter((i) => inPopulation(i, population));
  const groups = new Map<string, ClassifiedItem[]>();
  for (const item of items) {
    const key = cutValue(item, cut);
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  return [...groups]
    .map(([group, list]) => ({
      group,
      n: list.length,
      suppressed: list.length < minN,
      themes: themeStats(list, themeCodes, minN),
    }))
    .sort((a, b) => b.n - a.n || a.group.localeCompare(b.group));
}

export const RETURNER_SIGNALS = ["repeated", "intends_to_repeat"] as const;
export const NON_RETURNER_SIGNALS = ["lapsed", "switched_away"] as const;

export type ReturnerComparison = {
  returnersN: number;
  nonReturnersN: number;
  unclearExcluded: number;
  suppressed: boolean;
  rows: {
    theme: string;
    returners: ThemeStat;
    nonReturners: ThemeStat;
    /** Positive: more common among returners. Null when suppressed. */
    difference: number | null;
    /** True when the two 95% intervals do not overlap. */
    distinguishable: boolean;
  }[];
};

/** Q6: returners (repeated, intends_to_repeat) vs non-returners (lapsed, switched_away). `unclear` is excluded. */
export function compareReturners(
  all: ClassifiedItem[],
  population: Population,
  themeCodes: readonly string[],
  minN: number,
): ReturnerComparison {
  const items = all.filter((i) => inPopulation(i, population));
  const returners = items.filter((i) =>
    (RETURNER_SIGNALS as readonly string[]).includes(i.repeatSignal),
  );
  const non = items.filter((i) =>
    (NON_RETURNER_SIGNALS as readonly string[]).includes(i.repeatSignal),
  );
  const r = themeStats(returners, themeCodes, minN);
  const m = themeStats(non, themeCodes, minN);
  return {
    returnersN: returners.length,
    nonReturnersN: non.length,
    unclearExcluded: items.length - returners.length - non.length,
    suppressed: returners.length < minN || non.length < minN,
    rows: themeCodes.map((theme, idx) => {
      const a = r[idx];
      const b = m[idx];
      const both = a.interval && b.interval;
      return {
        theme,
        returners: a,
        nonReturners: b,
        difference: both ? a.interval!.share - b.interval!.share : null,
        distinguishable: both
          ? a.interval!.low > b.interval!.high ||
            b.interval!.low > a.interval!.high
          : false,
      };
    }),
  };
}

/**
 * Optional re-weighted share: band shares combined using an externally cited reference distribution.
 * Returns null unless every band with data has a reference weight (weights are renormalised to sum to 1).
 */
export function reweightedShare(
  bandShares: Record<string, number | null>,
  reference: Record<string, number> | null,
): number | null {
  if (!reference) return null;
  const bands = Object.keys(bandShares).filter((b) => bandShares[b] !== null);
  if (bands.length === 0 || bands.some((b) => reference[b] === undefined))
    return null;
  const total = bands.reduce((s, b) => s + reference[b], 0);
  if (total <= 0) return null;
  return bands.reduce(
    (s, b) => s + (bandShares[b] as number) * (reference[b] / total),
    0,
  );
}
