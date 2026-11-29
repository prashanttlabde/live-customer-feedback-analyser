import { and, eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import {
  aggregates,
  answers,
  classifications,
  corrections,
  goldenNotes,
  goldenResults,
  items,
  opportunityConfig,
  sources,
} from "@/db/schema";
import type { VisibleRun } from "@/lib/visible-run";
import { loadThemes } from "@/lib/themes";
import { RANKING_RULE } from "@/analysis/scoring";

export type Row = Record<string, unknown>;

const first20Words = (s: string | null) =>
  s ? s.trim().split(/\s+/).slice(0, 20).join(" ") : null;

const sameRun = (r: VisibleRun) =>
  and(
    eq(classifications.promptVersion, r.promptVersion),
    eq(classifications.themesVersion, r.themesVersion),
    eq(classifications.model, r.model),
  );

/**
 * Collected items. Full text is included only for sources whose `allow_raw_text_download` flag is true.
 * Otherwise only metadata and the short evidence quote (max 20 words) are published. Demo rows never appear.
 */
export async function itemsDataset(db: Db, run: VisibleRun): Promise<Row[]> {
  const rows = await db
    .select({
      id: items.id,
      source: sources.name,
      sourceType: sources.type,
      allowRaw: sources.allowRawTextDownload,
      publicUrl: items.publicUrl,
      rating: items.rating,
      postedAt: items.postedAt,
      voice: items.voice,
      language: items.language,
      text: items.text,
      quote: classifications.evidenceQuote,
    })
    .from(items)
    .innerJoin(sources, eq(sources.id, items.sourceId))
    .leftJoin(
      classifications,
      and(eq(classifications.itemId, items.id), sameRun(run)),
    )
    .where(
      and(
        eq(items.isDemo, false),
        eq(items.inScopeIndia, true),
        eq(sources.isDemo, false),
      ),
    );
  return rows.map((r) => ({
    item_id: r.id,
    source: r.source,
    source_type: r.sourceType,
    public_url: r.publicUrl,
    rating: r.rating,
    posted_at: r.postedAt?.toISOString() ?? null,
    voice: r.voice,
    language: r.language,
    analysed: r.quote !== null,
    text: r.allowRaw ? r.text : null,
    evidence_quote: first20Words(r.quote),
  }));
}

export async function classificationsDataset(
  db: Db,
  run: VisibleRun,
): Promise<Row[]> {
  const rows = await db
    .select({
      c: classifications,
      source: sources.name,
      publicUrl: items.publicUrl,
    })
    .from(classifications)
    .innerJoin(items, eq(items.id, classifications.itemId))
    .innerJoin(sources, eq(sources.id, items.sourceId))
    .where(
      and(
        sameRun(run),
        eq(items.isDemo, false),
        eq(items.inScopeIndia, true),
        eq(items.voice, "customer"),
      ),
    );
  return rows.map(({ c, source, publicUrl }) => ({
    item_id: c.itemId,
    source,
    public_url: publicUrl,
    category: c.category,
    journey_stage: c.journeyStage,
    repeat_signal: c.repeatSignal,
    themes: c.themes.join("|"),
    post_service_expectation: c.postServiceExpectation,
    need_trigger: c.needTrigger,
    alternatives_used: c.alternativesUsed.join("|"),
    reason_in_own_words: first20Words(c.reasonInOwnWords),
    unmet_need: c.unmetNeed,
    rebooking_was_redo_or_refund: c.rebookingWasRedoOrRefund,
    nothing_went_wrong_but_no_rebook: c.nothingWentWrongButNoRebook,
    is_demand_side_post: c.isDemandSidePost,
    city: c.city,
    household_type: c.householdType,
    discovery_channel: c.discoveryChannel,
    sentiment: c.sentiment,
    evidence_quote: first20Words(c.evidenceQuote),
    evidence_quote_en: c.evidenceQuoteEn,
    confidence: c.confidence,
  }));
}

async function snapshot(
  db: Db,
  run: VisibleRun,
  key: string,
): Promise<unknown> {
  const [row] = await db
    .select()
    .from(aggregates)
    .where(and(eq(aggregates.runId, run.id), eq(aggregates.viewKey, key)));
  return row?.payload ?? null;
}

type Stat = {
  theme: string;
  k: number;
  n: number;
  interval: { share: number; low: number; high: number } | null;
  intensity: number | null;
  suppressed: boolean;
};

export async function themesDataset(db: Db, run: VisibleRun): Promise<Row[]> {
  const stats =
    ((await snapshot(db, run, "theme_stats:default")) as Stat[] | null) ?? [];
  const label = new Map(loadThemes().themes.map((t) => [t.code, t.label]));
  return stats.map((s) => ({
    theme: s.theme,
    label: label.get(s.theme) ?? s.theme,
    items_with_theme: s.suppressed ? null : s.k,
    items_in_population: s.n,
    share: s.interval?.share ?? null,
    ci95_low: s.interval?.low ?? null,
    ci95_high: s.interval?.high ?? null,
    intensity_mean_abs_sentiment: s.intensity,
    note: s.suppressed ? "insufficient data" : "",
  }));
}

type Ranked = {
  theme: string;
  label: string;
  prevalence: number;
  intensity: number;
  controllability: number;
  linkToMetric: number;
  score: number;
  rationale: string | null;
};

export async function rankingDataset(db: Db, run: VisibleRun): Promise<Row[]> {
  const ranking = (await snapshot(db, run, "ranking:default")) as {
    ranked: Ranked[];
    outOfBounds: {
      theme: string;
      label: string;
      prevalence: number | null;
      rationale: string | null;
    }[];
  } | null;
  if (!ranking) return [];
  const ranked = ranking.ranked.map((r, i) => ({
    rank: i + 1,
    theme: r.theme,
    label: r.label,
    status: "ranked",
    prevalence: r.prevalence,
    intensity: r.intensity,
    controllability: r.controllability,
    link_to_metric: r.linkToMetric,
    score: r.score,
    rationale: r.rationale,
    rule: RANKING_RULE,
  }));
  const out = ranking.outOfBounds.map((o) => ({
    rank: null,
    theme: o.theme,
    label: o.label,
    status: "out_of_bounds",
    prevalence: o.prevalence,
    intensity: null,
    controllability: 0,
    link_to_metric: null,
    score: null,
    rationale: o.rationale,
    rule: RANKING_RULE,
  }));
  return [...ranked, ...out];
}

export async function evidenceDataset(db: Db) {
  const golden = await db.select().from(goldenResults);
  const corr = await db.select().from(corrections);
  // Only notes the admin has accepted or edited are published; unreviewed AI drafts stay private.
  const notes = (await db.select().from(goldenNotes)).filter(
    (n) => n.status === "accepted" || n.status === "edited",
  );
  return {
    failure_notes: notes.map((n) => ({
      item_id: n.itemId,
      failure_type: n.failureType,
      note: n.note,
      status: n.status,
      drafted_by: n.draftedBy,
      model: n.model,
      prompt_version: n.promptVersion,
    })),
    golden_results: golden.map((g) => ({
      model: g.model,
      prompt_version: g.promptVersion,
      field: g.field,
      agreement: g.agreement,
      disagreements: g.itemDiffs,
    })),
    corrections: corr.map((c) => ({
      item_id: c.itemId,
      ai_output: c.aiOutput,
      corrected_output: c.correctedOutput,
      reason: c.reason,
      date: c.correctedAt.toISOString().slice(0, 10),
    })),
  };
}

export async function answersDataset(db: Db, run: VisibleRun): Promise<Row[]> {
  const rows = await db.select().from(answers).where(eq(answers.runId, run.id));
  return rows
    .sort((a, b) => a.questionNo - b.questionNo)
    .map((a) => {
      const j = a.answerJson as Record<string, unknown>;
      return {
        question_no: a.questionNo,
        question: j.question,
        answer: j.answer,
        confidence: j.confidence,
        limitations: j.limitations,
        stats: j.stats,
        extra: j.extra,
        quotes: j.quotes,
        status: a.status,
      };
    });
}

export async function configRows(db: Db): Promise<Row[]> {
  const rows = await db.select().from(opportunityConfig);
  return rows.map((r) => ({
    theme: r.themeCode,
    controllability: r.controllability,
    link_to_metric: r.linkToMetric,
    rationale: r.rationale,
  }));
}

export const DATA_DICTIONARY = `# Data dictionary

Every file is stamped in \`stamp.json\` with run id, date, prompt version and model. Counts are computed by code from the database.
Demo data and personal information are never included. Only items in scope for India are included: items from other markets are kept in the database but excluded. Third-party text is included only for sources flagged as allowed; otherwise only a quote of at most 20 words, the source name and the public link are provided.

## items (collected items)
- item_id: stable id. source, source_type: where the item came from. public_url: link to the public post, when one exists.
- rating: 1-5 stars when the source has them. posted_at: posting time. voice: customer or company (company items never enter customer statistics).
- language: en, hi, hinglish or other (heuristic). analysed: true when the item was classified in this run.
- text: full text, only for sources with raw-text download enabled; empty otherwise. evidence_quote: verbatim phrase of at most 20 words.

## classifications (one row per analysed customer item)
- category, journey_stage, repeat_signal (repeated, intends_to_repeat, lapsed, switched_away, unclear), themes (codes separated by |).
- post_service_expectation, need_trigger, reason_in_own_words, unmet_need: short phrases derived from the item.
- alternatives_used, rebooking_was_redo_or_refund, nothing_went_wrong_but_no_rebook, is_demand_side_post, city, household_type, discovery_channel.
- sentiment: -2 to 2. confidence: 1 to 5 (model's own). evidence_quote: verbatim; evidence_quote_en: English gloss when the quote is not English.

## themes (theme summary)
- items_with_theme / items_in_population: counts. share with ci95_low and ci95_high: 95% Wilson interval. intensity: mean absolute sentiment. "insufficient data" means the group is below the minimum sample size.
- Population: customer voice, excluding InstaHelp and off-topic (T17) items.

## ranking (opportunity ranking)
- score = prevalence x controllability x link_to_metric. Themes with controllability 0 need a forbidden lever and are listed as out_of_bounds, not ranked. The exact rule is in the rule column.
- Controllability and link values and their rationale were proposed by the analyst and are editable.

## evidence (golden set, failure notes and corrections)
- golden_results: agreement between hand labels and the engine per field. failure_notes: one note per mismatched item, drafted with AI assistance and accepted or edited by the admin (unreviewed drafts are not published). corrections: places where AI output was corrected, with the reason.

## answers (Q1-Q8)
- answer text written from code-supplied numbers; stats and quotes are the evidence; confidence is computed by code from sample size and source mix; limitations are listed.

## Known limits
Public posts over-represent bad experiences, and customers who never came back leave no trace. Some sources supplied paraphrased summaries rather than verbatim text; these are labelled "summarised" in the source name.
`;
