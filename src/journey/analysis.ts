import { wilsonInterval, type Interval } from "@/analysis/wilson";
import { ratingBand } from "@/analysis/types";
import { PHASE_LABEL, STEPS, UNASSIGNED, type MetricPhase } from "./steps";

export type TaggedItem = {
  itemId: string;
  source: string;
  rating: number | null;
  postedAt: Date | null;
  category: string;
  city: string | null;
  householdType: string;
  repeatSignal: string;
  themes: string[];
  primaryStep: string;
  secondarySteps: string[];
  experience: string;
  userStageHint: string;
  sentiment: number;
  evidenceQuote: string;
  confidence: number;
};

export type JourneyFilters = {
  source: string | null;
  band: string | null;
  category: string | null;
  city: string | null;
  household: string | null;
  stage: string | null;
  from: string | null;
  to: string | null;
  lens: "all" | "post";
};

export function applyJourneyFilters(
  items: TaggedItem[],
  f: JourneyFilters,
): TaggedItem[] {
  return items.filter((i) => {
    if (f.source && i.source !== f.source) return false;
    if (f.band && ratingBand(i.rating) !== f.band) return false;
    if (f.category && i.category !== f.category) return false;
    if (f.city && (i.city ?? "unknown") !== f.city) return false;
    if (f.household && i.householdType !== f.household) return false;
    if (f.stage && i.userStageHint !== f.stage) return false;
    const day = i.postedAt ? i.postedAt.toISOString().slice(0, 10) : null;
    if (f.from && (!day || day < f.from)) return false;
    if (f.to && (!day || day > f.to)) return false;
    return true;
  });
}

export type StepSummary = {
  step: string;
  label: string;
  metricPhase: MetricPhase;
  phaseLabel: string;
  n: number;
  share: Interval | null;
  experience: { pain: number; neutral: number; delight: number; mixed: number };
  meanSentiment: number | null;
  suppressed: boolean;
};

/** Per-step counts over assigned items. `unassigned` items are excluded from step counts and returned separately. */
export function stepSummary(
  tagged: TaggedItem[],
  minN: number,
  lens: "all" | "post",
): { steps: StepSummary[]; assigned: number; unassigned: number } {
  const assigned = tagged.filter((t) => t.primaryStep !== UNASSIGNED);
  const unassigned = tagged.length - assigned.length;
  const steps = STEPS.filter(
    (s) => lens === "all" || s.metricPhase === "post_service_and_return",
  ).map((s) => {
    const rows = assigned.filter((t) => t.primaryStep === s.code);
    const exp = { pain: 0, neutral: 0, delight: 0, mixed: 0 };
    for (const r of rows)
      if (r.experience in exp) exp[r.experience as keyof typeof exp] += 1;
    const suppressed = rows.length < minN;
    return {
      step: s.code,
      label: s.label,
      metricPhase: s.metricPhase,
      phaseLabel: PHASE_LABEL[s.metricPhase],
      n: rows.length,
      share:
        suppressed || assigned.length === 0
          ? null
          : wilsonInterval(rows.length, assigned.length),
      experience: exp,
      meanSentiment:
        rows.length === 0
          ? null
          : rows.reduce((a, r) => a + r.sentiment, 0) / rows.length,
      suppressed,
    };
  });
  return { steps, assigned: assigned.length, unassigned };
}

export type CrossTab = {
  columns: { key: string; total: number; suppressed: boolean }[];
  rows: { step: string; label: string; cells: (number | null)[] }[];
};

/** Step × group counts. A group with fewer than `minN` assigned items is shown as insufficient data. */
export function crossTab(
  tagged: TaggedItem[],
  lens: "all" | "post",
  pick: (t: TaggedItem) => string[],
  minN: number,
): CrossTab {
  const assigned = tagged.filter((t) => t.primaryStep !== UNASSIGNED);
  const totals = new Map<string, number>();
  for (const t of assigned)
    for (const k of new Set(pick(t))) totals.set(k, (totals.get(k) ?? 0) + 1);
  const columns = [...totals]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 12)
    .map(([key, total]) => ({ key, total, suppressed: total < minN }));
  const rows = STEPS.filter(
    (s) => lens === "all" || s.metricPhase === "post_service_and_return",
  ).map((s) => ({
    step: s.code,
    label: s.label,
    cells: columns.map((c) =>
      c.suppressed
        ? null
        : assigned.filter(
            (t) => t.primaryStep === s.code && pick(t).includes(c.key),
          ).length,
    ),
  }));
  return { columns, rows };
}

export const RETURNER = ["repeated", "intends_to_repeat"];
export const NON_RETURNER = ["lapsed", "switched_away"];
export const repeatGroup = (t: TaggedItem): string[] =>
  RETURNER.includes(t.repeatSignal)
    ? ["returners"]
    : NON_RETURNER.includes(t.repeatSignal)
      ? ["non-returners"]
      : [];
