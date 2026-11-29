import type { ThemeStat } from "./aggregate";

export const RANKING_RULE =
  "Score = prevalence × controllability × link to metric. Prevalence is the share of customer-voice items carrying the theme; controllability (0-3, admin) is how much the customer-side product can influence it (0 = needs a forbidden lever: discounts, coupons, memberships, pricing, or professional earnings or management); link to metric (1-3, admin) is how directly it affects rebooking within 90 days. Ties are broken by intensity (mean absolute sentiment), then by name. Themes with controllability 0 are excluded from the ranking and listed separately.";

export type ThemeConfig = {
  theme: string;
  label: string;
  controllability: number | null;
  linkToMetric: number | null;
  rationale: string | null;
  confirmedByAdmin: boolean;
};

export type RankedTheme = {
  theme: string;
  label: string;
  prevalence: number;
  intensity: number;
  controllability: number;
  linkToMetric: number;
  score: number;
  rationale: string | null;
};

export type Ranking = {
  ranked: RankedTheme[];
  outOfBounds: {
    theme: string;
    label: string;
    prevalence: number | null;
    rationale: string | null;
  }[];
  awaitingAdmin: string[];
  suppressed: string[];
};

/** Ranks themes by the printed rule. Only admin-confirmed configurations are scored. */
export function rankOpportunities(
  stats: ThemeStat[],
  configs: ThemeConfig[],
): Ranking {
  const byTheme = new Map(stats.map((s) => [s.theme, s]));
  const ranked: RankedTheme[] = [];
  const outOfBounds: Ranking["outOfBounds"] = [];
  const awaitingAdmin: string[] = [];
  const suppressed: string[] = [];

  for (const config of configs) {
    const stat = byTheme.get(config.theme);
    if (!stat) continue;
    const complete =
      config.confirmedByAdmin &&
      config.controllability !== null &&
      config.linkToMetric !== null;
    if (!complete) {
      awaitingAdmin.push(config.theme);
      continue;
    }
    if (config.controllability === 0) {
      outOfBounds.push({
        theme: config.theme,
        label: config.label,
        prevalence: stat.interval?.share ?? null,
        rationale: config.rationale,
      });
      continue;
    }
    if (stat.suppressed || !stat.interval) {
      suppressed.push(config.theme);
      continue;
    }
    ranked.push({
      theme: config.theme,
      label: config.label,
      prevalence: stat.interval.share,
      intensity: stat.intensity ?? 0,
      controllability: config.controllability as number,
      linkToMetric: config.linkToMetric as number,
      score:
        stat.interval.share *
        (config.controllability as number) *
        (config.linkToMetric as number),
      rationale: config.rationale,
    });
  }
  ranked.sort(
    (a, b) =>
      b.score - a.score ||
      b.intensity - a.intensity ||
      a.label.localeCompare(b.label),
  );
  return { ranked, outOfBounds, awaitingAdmin, suppressed };
}
