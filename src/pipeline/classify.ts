import { and, eq, notInArray, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { withDbRetry } from "@/db/retry";
import {
  classificationFailures,
  classifications,
  items,
  runs,
  sources,
} from "@/db/schema";
import {
  FatalLlmError,
  QuotaExhaustedError,
  TransientLlmError,
} from "@/lib/llm/types";
import type { LlmRunner } from "@/lib/llm/runner";
import { seededShuffle } from "@/lib/random";
import { themeListForPrompt, type ThemeFile } from "@/lib/themes";
import {
  classificationSchema,
  clampQuoteFields,
  nearestVerbatimSpan,
  quoteIsVerbatim,
  semanticProblem,
  type Classification,
} from "@/schemas/classification";
import { batchJsonSchema } from "./classify-schema";

export const PROMPT_VERSION = "classify.v1";
export const MAX_ITEM_CHARS = 1200;
const MAX_FAILED_ATTEMPTS = 3;
/** Measured on real runs: completion size dominates because reasoning tokens count. */
export const DEFAULT_TOKENS_PER_ITEM = 870;

export type PendingItem = { id: string; source: string; text: string };

export type ClassifyConfig = {
  model: string;
  promptTemplate: string;
  themes: ThemeFile;
  batchSize: number;
  runId: string;
};

/** Seeded selection with per-source caps; skips items already classified for this prompt, themes and model. */
export async function selectPending(
  db: Db,
  params: {
    model: string;
    themesVersion: string;
    caps: Record<string, number>;
    defaultCap: number;
    seed: number;
  },
): Promise<PendingItem[]> {
  const done = db
    .select({ id: classifications.itemId })
    .from(classifications)
    .where(
      and(
        eq(classifications.promptVersion, PROMPT_VERSION),
        eq(classifications.themesVersion, params.themesVersion),
        eq(classifications.model, params.model),
      ),
    );
  const exhausted = db
    .select({ id: classificationFailures.itemId })
    .from(classificationFailures)
    .where(
      and(
        eq(classificationFailures.promptVersion, PROMPT_VERSION),
        sql`${classificationFailures.attempts} >= ${MAX_FAILED_ATTEMPTS}`,
      ),
    );
  const rows = await db
    .select({ id: items.id, source: sources.name, text: items.text })
    .from(items)
    .innerJoin(sources, eq(sources.id, items.sourceId))
    .where(
      and(
        eq(items.voice, "customer"),
        eq(items.isDemo, false),
        eq(items.inScopeIndia, true),
        notInArray(items.id, done),
        notInArray(items.id, exhausted),
      ),
    );

  const bySource = new Map<string, PendingItem[]>();
  for (const r of rows)
    bySource.set(r.source, [...(bySource.get(r.source) ?? []), r]);
  const selected: PendingItem[] = [];
  for (const [source, list] of bySource) {
    const alreadyDone = await countDone(db, source, params);
    const cap = (params.caps[source] ?? params.defaultCap) - alreadyDone;
    if (cap > 0)
      selected.push(...seededShuffle(list, params.seed).slice(0, cap));
  }
  // Interleave sources so any partial run is still a mixed sample.
  return seededShuffle(selected, params.seed + 7);
}

async function countDone(
  db: Db,
  source: string,
  params: { model: string; themesVersion: string },
): Promise<number> {
  const rows = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(classifications)
    .innerJoin(items, eq(items.id, classifications.itemId))
    .innerJoin(sources, eq(sources.id, items.sourceId))
    .where(
      and(
        eq(sources.name, source),
        eq(items.inScopeIndia, true),
        eq(classifications.promptVersion, PROMPT_VERSION),
        eq(classifications.themesVersion, params.themesVersion),
        eq(classifications.model, params.model),
      ),
    );
  return rows[0]?.n ?? 0;
}

export type Estimate = {
  items: number;
  batches: number;
  tokens: number;
  days: number;
  minutes: number;
};

export function estimateRun(
  itemCount: number,
  batchSize: number,
  tokensPerItem: number,
  limits: { tokensPerDay: number; tokensPerMinute: number },
): Estimate {
  const tokens = itemCount * tokensPerItem;
  return {
    items: itemCount,
    batches: Math.ceil(itemCount / batchSize),
    tokens,
    days: Math.max(1, Math.ceil(tokens / limits.tokensPerDay)),
    minutes: Math.ceil(tokens / limits.tokensPerMinute),
  };
}

function buildRequest(
  config: ClassifyConfig,
  batch: PendingItem[],
  notes?: string,
) {
  const system = config.promptTemplate.replace(
    "{{THEMES}}",
    themeListForPrompt(config.themes),
  );
  const user =
    batch
      .map((it, i) => `[${i + 1}] ${it.text.slice(0, MAX_ITEM_CHARS)}`)
      .join("\n\n") + (notes ? `\n\n${notes}` : "");
  return {
    model: config.model,
    system,
    user,
    schemaName: "classifications",
    jsonSchema: batchJsonSchema(config.themes.themes.map((t) => t.code)),
    maxCompletionTokens: 450 * batch.length + 600,
  };
}

type Outcome =
  | { ok: true; value: Classification; raw: unknown }
  | { ok: false; problem: string };

/** Validates the model's batch response item by item against schema and semantic rules. */
export function validateBatch(
  content: string,
  batch: PendingItem[],
  validThemes: ReadonlySet<string>,
): Outcome[] {
  const outcomes: Outcome[] = batch.map(() => ({
    ok: false,
    problem: "item missing from the response",
  }));
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch {
    return outcomes.map(() => ({
      ok: false as const,
      problem: "response was not valid JSON",
    }));
  }
  const entries = Array.isArray((parsed as { items?: unknown }).items)
    ? (parsed as { items: unknown[] }).items
    : [];
  for (const entry of entries) {
    const n = (entry as { n?: unknown }).n;
    if (typeof n !== "number" || n < 1 || n > batch.length) continue;
    const result = classificationSchema.safeParse(clampQuoteFields(entry));
    if (!result.success) {
      const issue = result.error.issues[0];
      outcomes[n - 1] = {
        ok: false,
        problem: `${issue.path.join(".")}: ${issue.message}`,
      };
      continue;
    }
    const text = batch[n - 1].text;
    let value = result.data;
    let raw: unknown = entry;
    if (!quoteIsVerbatim(value.evidence_quote, text)) {
      const span = nearestVerbatimSpan(value.evidence_quote, text);
      if (span) {
        raw = {
          ...(entry as object),
          original_evidence_quote: value.evidence_quote,
          quote_snapped_by_code: true,
        };
        value = { ...value, evidence_quote: span };
      }
    }
    const problem = semanticProblem(value, text, validThemes);
    outcomes[n - 1] = problem
      ? { ok: false, problem }
      : { ok: true, value, raw };
  }
  return outcomes;
}

export type BatchReport = {
  stored: number;
  failed: number;
  promptTokens: number;
};

async function store(
  db: Db,
  config: ClassifyConfig,
  item: PendingItem,
  value: Classification,
  raw: unknown,
) {
  await db
    .insert(classifications)
    .values({
      itemId: item.id,
      runId: config.runId,
      promptVersion: PROMPT_VERSION,
      themesVersion: config.themes.version,
      model: config.model,
      rawJson: raw as object,
      category: value.category,
      journeyStage: value.journey_stage,
      repeatSignal: value.repeat_signal,
      themes: value.themes,
      postServiceExpectation: value.post_service_expectation,
      needTrigger: value.need_trigger,
      alternativesUsed: value.alternatives_used,
      reasonInOwnWords: value.reason_in_own_words,
      unmetNeed: value.unmet_need,
      rebookingWasRedoOrRefund: value.rebooking_was_redo_or_refund,
      nothingWentWrongButNoRebook: value.nothing_went_wrong_but_no_rebook,
      isDemandSidePost: value.is_demand_side_post,
      city: value.city,
      householdType: value.household_type,
      discoveryChannel: value.discovery_channel,
      sentiment: value.sentiment,
      evidenceQuote: value.evidence_quote,
      evidenceQuoteEn: value.evidence_quote_en,
      reasoning: value.reasoning,
      confidence: value.confidence,
    })
    .onConflictDoNothing();
  await db
    .delete(classificationFailures)
    .where(
      and(
        eq(classificationFailures.itemId, item.id),
        eq(classificationFailures.promptVersion, PROMPT_VERSION),
      ),
    );
}

async function recordFailure(db: Db, item: PendingItem, error: string) {
  await withDbRetry(() => recordFailureOnce(db, item, error));
}

async function recordFailureOnce(db: Db, item: PendingItem, error: string) {
  await db
    .insert(classificationFailures)
    .values({
      itemId: item.id,
      promptVersion: PROMPT_VERSION,
      error: error.slice(0, 500),
    })
    .onConflictDoNothing();
  await db
    .update(classificationFailures)
    .set({
      attempts: sql`${classificationFailures.attempts} + 1`,
      error: error.slice(0, 500),
      lastAttemptAt: new Date(),
    })
    .where(
      and(
        eq(classificationFailures.itemId, item.id),
        eq(classificationFailures.promptVersion, PROMPT_VERSION),
      ),
    );
}

/** One batch: classify, validate, one repair retry naming each broken rule, store, log failures. */
export async function classifyBatch(
  db: Db,
  runner: LlmRunner,
  config: ClassifyConfig,
  batch: PendingItem[],
): Promise<BatchReport> {
  const validThemes = new Set(config.themes.themes.map((t) => t.code));
  const first = await runner.run(buildRequest(config, batch));
  let outcomes = validateBatch(first.content, batch, validThemes);
  let promptTokens = first.promptTokens;

  const failedIdx = outcomes.flatMap((o, i) => (o.ok ? [] : [i]));
  if (failedIdx.length > 0) {
    const retryBatch = failedIdx.map((i) => batch[i]);
    const notes = failedIdx
      .map(
        (i, j) =>
          `Item [${j + 1}] was rejected: ${(outcomes[i] as { problem: string }).problem}. Fix it.`,
      )
      .join("\n");
    const second = await runner.run(buildRequest(config, retryBatch, notes));
    promptTokens += second.promptTokens;
    const retried = validateBatch(second.content, retryBatch, validThemes);
    outcomes = outcomes.map((o, i) => {
      const pos = failedIdx.indexOf(i);
      return pos >= 0 ? retried[pos] : o;
    });
  }

  let stored = 0;
  let failed = 0;
  for (let i = 0; i < batch.length; i += 1) {
    const o = outcomes[i];
    if (o.ok) {
      await store(db, config, batch[i], o.value, o.raw);
      stored += 1;
    } else {
      await recordFailure(db, batch[i], o.problem);
      failed += 1;
    }
  }
  return { stored, failed, promptTokens };
}

export async function ensureRun(
  db: Db,
  config: Omit<ClassifyConfig, "runId">,
): Promise<string> {
  const [existing] = await db
    .select({ id: runs.id })
    .from(runs)
    .where(eq(runs.status, "draft"))
    .limit(1);
  if (existing) {
    await db
      .update(runs)
      .set({
        promptVersions: { classify: PROMPT_VERSION },
        models: { classify: config.model },
        themesVersion: config.themes.version,
      })
      .where(eq(runs.id, existing.id));
    return existing.id;
  }
  const [created] = await db
    .insert(runs)
    .values({
      promptVersions: { classify: PROMPT_VERSION },
      models: { classify: config.model },
      themesVersion: config.themes.version,
    })
    .returning({ id: runs.id });
  return created.id;
}

export async function pauseRun(db: Db, runId: string, until: Date | null) {
  await withDbRetry(() =>
    db.update(runs).set({ pausedUntil: until }).where(eq(runs.id, runId)),
  );
}

export type ClassifyOutcome =
  | { status: "complete"; stored: number; failed: number }
  | { status: "paused"; stored: number; failed: number; resumeAt: Date | null };

export async function runClassification(
  db: Db,
  runner: LlmRunner,
  config: ClassifyConfig,
  pending: PendingItem[],
  onProgress: (message: string) => void,
): Promise<ClassifyOutcome> {
  let stored = 0;
  let failed = 0;
  for (let i = 0; i < pending.length; i += config.batchSize) {
    const batch = pending.slice(i, i + config.batchSize);
    try {
      const report = await classifyBatch(db, runner, config, batch);
      stored += report.stored;
      failed += report.failed;
      onProgress(
        `batch ${i / config.batchSize + 1}: stored ${report.stored}, failed ${report.failed} (total stored ${stored})`,
      );
    } catch (error) {
      if (error instanceof QuotaExhaustedError) {
        await pauseRun(db, config.runId, error.resumeAt);
        return { status: "paused", stored, failed, resumeAt: error.resumeAt };
      }
      if (
        error instanceof TransientLlmError ||
        error instanceof FatalLlmError
      ) {
        // A batch that keeps failing is logged per item and skipped; the run carries on.
        for (const item of batch)
          await recordFailure(db, item, `batch failed: ${error.message}`);
        failed += batch.length;
        onProgress(
          `batch ${i / config.batchSize + 1}: FAILED (${error.name}), ${batch.length} items logged`,
        );
        continue;
      }
      throw error;
    }
  }
  await pauseRun(db, config.runId, null);
  return { status: "complete", stored, failed };
}
