import {
  compareReturners,
  cutThemeStats,
  themeStats,
  type CutKey,
} from "@/analysis/aggregate";
import type { LoadedClassification } from "@/analysis/load";
import { DEFAULT_POPULATION, inPopulation, ratingBand } from "@/analysis/types";
import { groupUnmetNeeds } from "@/analysis/unmet";
import { wilsonInterval } from "@/analysis/wilson";
import type { ThemeFile } from "@/lib/themes";
import { quoteIsVerbatim } from "@/schemas/classification";

export type Stat = {
  label: string;
  k: number;
  n: number;
  share: number | null;
  low: number | null;
  high: number | null;
};
export type Quote = { itemId: string; source: string; quote: string };
export type Confidence = "low" | "medium" | "high";

export type FactPack = {
  questionNo: number;
  stats: Stat[];
  extra: string[];
  quotes: Quote[];
  limitations: string[];
  confidence: Confidence;
  /** Items the answer is based on (size of the relevant subset). */
  relevantN: number;
};

export { QUESTIONS } from "@/lib/nav";

const SUMMARISED = /summarised/i;

function stat(label: string, k: number, n: number, minN: number): Stat {
  if (n < minN) return { label, k: 0, n, share: null, low: null, high: null };
  const w = wilsonInterval(k, n);
  return {
    label,
    k,
    n,
    share: w?.share ?? null,
    low: w?.low ?? null,
    high: w?.high ?? null,
  };
}

/** Up to `max` quotes: highest confidence first, spread across sources, each verified as an exact substring. */
export function pickQuotes(items: LoadedClassification[], max = 5): Quote[] {
  const sorted = [...items]
    .filter((i) => quoteIsVerbatim(i.evidenceQuote, i.text))
    .sort(
      (a, b) => b.confidence - a.confidence || a.itemId.localeCompare(b.itemId),
    );
  const picked: LoadedClassification[] = [];
  const perSource = new Map<string, number>();
  for (const item of sorted) {
    if (picked.length >= max) break;
    if ((perSource.get(item.source) ?? 0) >= 2) continue;
    picked.push(item);
    perSource.set(item.source, (perSource.get(item.source) ?? 0) + 1);
  }
  return picked.map((i) => ({
    itemId: i.itemId,
    source: i.source,
    quote: i.evidenceQuote,
  }));
}

export function confidenceFor(
  relevantN: number,
  population: LoadedClassification[],
): Confidence {
  let level = relevantN >= 150 ? 2 : relevantN >= 40 ? 1 : 0;
  const n = population.length || 1;
  const summarisedShare =
    population.filter((i) => SUMMARISED.test(i.source)).length / n;
  const negativeShare =
    population.filter((i) => ratingBand(i.rating) === "1-2 stars").length / n;
  if (summarisedShare > 0.2 || negativeShare > 0.6) level -= 1;
  return (["low", "medium", "high"] as const)[Math.max(0, level)];
}

export function limitationsFor(
  population: LoadedClassification[],
  relevantN: number,
  minN: number,
): string[] {
  const n = population.length || 1;
  const pct = (x: number) => `${Math.round((x / n) * 100)}%`;
  const out = [
    `Based on ${relevantN} relevant items out of ${population.length} analysed customer items.`,
    `Rating mix of analysed items: ${pct(population.filter((i) => ratingBand(i.rating) === "1-2 stars").length)} are 1-2 stars, ${pct(population.filter((i) => ratingBand(i.rating) === "4-5 stars").length)} are 4-5 stars, ${pct(population.filter((i) => i.rating === null).length)} have no rating.`,
    "Public posts over-represent bad experiences, and customers who never came back leave no trace.",
  ];
  const summarised = population.filter((i) => SUMMARISED.test(i.source)).length;
  if (summarised > 0)
    out.push(
      `${summarised} analysed items come from sources that supplied paraphrased summaries, not verbatim text.`,
    );
  if (relevantN < minN) out.push("Too few relevant items for stable numbers.");
  return out;
}

const withValue = (
  items: LoadedClassification[],
  pick: (i: LoadedClassification) => string | null,
) => items.filter((i) => (pick(i) ?? "").trim().length > 0);

export function buildFactPack(
  questionNo: number,
  all: LoadedClassification[],
  themes: ThemeFile,
  minN: number,
): FactPack {
  const pop = all.filter((i) => inPopulation(i, DEFAULT_POPULATION));
  const codes = themes.themes.map((t) => t.code);
  const label = new Map(themes.themes.map((t) => [t.code, t.label]));
  const themeStatsFor = (
    list: LoadedClassification[],
    wanted: string[],
  ): Stat[] =>
    themeStats(list, codes, minN)
      .filter((t) => wanted.includes(t.theme))
      .map((t) => ({
        label: `${t.theme} ${label.get(t.theme)}`,
        k: t.k,
        n: t.n,
        share: t.interval?.share ?? null,
        low: t.interval?.low ?? null,
        high: t.interval?.high ?? null,
      }));
  const phraseLines = (phrases: string[], top = 5) =>
    groupUnmetNeeds(phrases)
      .slice(0, top)
      .map((g) => `Phrase group "${g.examples[0]}" appears ${g.count} times`);

  let relevant: LoadedClassification[] = [];
  let stats: Stat[] = [];
  let extra: string[] = [];

  switch (questionNo) {
    case 1: {
      relevant = withValue(pop, (i) => i.postServiceExpectation);
      stats = [
        stat(
          "Items stating an expectation after the booking",
          relevant.length,
          pop.length,
          minN,
        ),
        ...themeStatsFor(pop, ["T10", "T01", "T03", "T15"]),
      ];
      extra = phraseLines(
        relevant.map((i) => i.postServiceExpectation as string),
      );
      break;
    }
    case 2: {
      relevant = withValue(pop, (i) => i.needTrigger);
      stats = [
        stat(
          "Items describing how or when a need arose",
          relevant.length,
          pop.length,
          minN,
        ),
        ...themeStatsFor(pop, ["T05", "T14"]),
      ];
      extra = phraseLines(relevant.map((i) => i.needTrigger as string));
      break;
    }
    case 3:
    case 5: {
      const kinds =
        questionNo === 3
          ? [
              "local_provider",
              "neighbour",
              "family",
              "whatsapp_group",
              "other_app",
              "diy",
              "professional_direct",
            ]
          : [
              "local_provider",
              "neighbour",
              "family",
              "whatsapp_group",
              "professional_direct",
              "diy",
            ];
      relevant = pop.filter((i) =>
        i.alternativesUsed.some((a) => kinds.includes(a)),
      );
      stats = [
        ...kinds.map((k) =>
          stat(
            `Alternative mentioned: ${k}`,
            pop.filter((i) => i.alternativesUsed.includes(k)).length,
            pop.length,
            minN,
          ),
        ),
        ...themeStatsFor(
          pop,
          questionNo === 3 ? ["T06", "T08", "T12"] : ["T08", "T07"],
        ),
      ];
      break;
    }
    case 4: {
      relevant = pop.filter(
        (i) =>
          i.reasonInOwnWords && quoteIsVerbatim(i.reasonInOwnWords, i.text),
      );
      const signal = (s: string) =>
        pop.filter((i) => i.repeatSignal === s).length;
      stats = [
        stat(
          "Repeated or intends to repeat",
          signal("repeated") + signal("intends_to_repeat"),
          pop.length,
          minN,
        ),
        stat(
          "Lapsed or switched away",
          signal("lapsed") + signal("switched_away"),
          pop.length,
          minN,
        ),
        stat(
          "Nothing went wrong but did not rebook",
          pop.filter((i) => i.nothingWentWrongButNoRebook).length,
          pop.length,
          minN,
        ),
        stat(
          "No rebooking signal in the text",
          signal("unclear"),
          pop.length,
          minN,
        ),
      ];
      break;
    }
    case 6: {
      const cmp = compareReturners(all, DEFAULT_POPULATION, codes, minN);
      relevant = pop.filter((i) => i.repeatSignal !== "unclear");
      stats = cmp.rows
        .filter((r) => r.difference !== null)
        .sort(
          (a, b) =>
            Math.abs(b.difference as number) - Math.abs(a.difference as number),
        )
        .slice(0, 6)
        .flatMap((r) => [
          {
            ...stat(
              `Returners: ${r.theme} ${label.get(r.theme)}`,
              r.returners.k,
              r.returners.n,
              minN,
            ),
          },
          {
            ...stat(
              `Non-returners: ${r.theme} ${label.get(r.theme)}`,
              r.nonReturners.k,
              r.nonReturners.n,
              minN,
            ),
          },
        ]);
      extra = [
        `Returners n=${cmp.returnersN}, non-returners n=${cmp.nonReturnersN}, no signal (excluded) n=${cmp.unclearExcluded}`,
        ...cmp.rows
          .filter((r) => r.distinguishable)
          .map(
            (r) => `${r.theme} ${label.get(r.theme)}: intervals do not overlap`,
          ),
      ];
      if (cmp.suppressed)
        extra.push(
          "Insufficient data in one of the groups: comparison suppressed.",
        );
      break;
    }
    case 7: {
      relevant = pop;
      const cuts: CutKey[] = [
        "category",
        "city",
        "householdType",
        "discoveryChannel",
      ];
      for (const cut of cuts) {
        for (const g of cutThemeStats(
          all,
          DEFAULT_POPULATION,
          cut,
          codes,
          minN,
        ).slice(0, 4)) {
          if (g.suppressed) {
            extra.push(`${cut} = ${g.group}: insufficient data (n=${g.n})`);
            continue;
          }
          const top = [...g.themes]
            .filter((t) => t.k > 0)
            .sort((a, b) => b.k - a.k)[0];
          if (top)
            extra.push(
              `${cut} = ${g.group} (n=${g.n}): top theme ${top.theme} ${label.get(top.theme)} in ${top.k} items`,
            );
        }
      }
      break;
    }
    default: {
      relevant = withValue(pop, (i) => i.unmetNeed);
      stats = [
        stat("Items stating an unmet need", relevant.length, pop.length, minN),
      ];
      extra = phraseLines(
        relevant.map((i) => i.unmetNeed as string),
        8,
      );
    }
  }
  return {
    questionNo,
    stats,
    extra,
    quotes: pickQuotes(relevant.length > 0 ? relevant : pop),
    limitations: limitationsFor(pop, relevant.length, minN),
    confidence: confidenceFor(relevant.length, pop),
    relevantN: relevant.length,
  };
}

export function factPackText(pack: FactPack): string {
  // Small shares keep one decimal so that 1 of 214 reads as 0.5%, never as 0%.
  const pct = (v: number | null) =>
    v === null
      ? "insufficient data"
      : `${(v * 100).toFixed(v > 0 && v < 0.1 ? 1 : 0)}%`;
  const lines = pack.stats.map((s) =>
    s.share === null
      ? `${s.label}: insufficient data (n=${s.n})`
      : `${s.label}: ${s.k} of ${s.n} items = ${pct(s.share)} (95% range ${pct(s.low)} to ${pct(s.high)})`,
  );
  return [...lines, ...pack.extra].join("\n");
}
