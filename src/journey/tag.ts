import { readFileSync } from "node:fs";
import { and, eq, notInArray, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { withDbRetry } from "@/db/retry";
import { classifications, items, sources } from "@/db/schema";
import { journeyRuns, journeyTags } from "@/db/journey-schema";
import {
  FatalLlmError,
  QuotaExhaustedError,
  TransientLlmError,
} from "@/lib/llm/types";
import type { LlmRunner } from "@/lib/llm/runner";
import { seededShuffle } from "@/lib/random";
import { ratingBand } from "@/analysis/types";
import { journeyBatchJsonSchema, validateJourneyEntry } from "./schema";
import { JOURNEY_VERSION, stepsForPrompt } from "./steps";

export const TOKENS_PER_ITEM = 500;
const MAX_ITEM_CHARS = 1000;

export type JourneyScope = { source?: string; band?: string; limit?: number };
export type MainRun = {
  promptVersion: string;
  themesVersion: string;
  model: string;
};
export type PendingJourneyItem = { id: string; text: string };

/** Reads the main classification (never writes it). Off-topic (T17-only) items are not tagged. */
export async function selectJourneyPending(
  db: Db,
  main: MainRun,
  journeyRunId: string,
  scope: JourneyScope,
  seed: number,
): Promise<PendingJourneyItem[]> {
  const done = db
    .select({ id: journeyTags.itemId })
    .from(journeyTags)
    .where(eq(journeyTags.journeyRunId, journeyRunId));
  const rows = await db
    .select({
      id: items.id,
      text: items.text,
      rating: items.rating,
      source: sources.name,
    })
    .from(classifications)
    .innerJoin(items, eq(items.id, classifications.itemId))
    .innerJoin(sources, eq(sources.id, items.sourceId))
    .where(
      and(
        eq(classifications.promptVersion, main.promptVersion),
        eq(classifications.themesVersion, main.themesVersion),
        eq(classifications.model, main.model),
        eq(items.voice, "customer"),
        eq(items.isDemo, false),
        eq(items.inScopeIndia, true),
        sql`not (${classifications.themes} = array['T17']::text[])`,
        notInArray(items.id, done),
      ),
    );
  let list = rows.filter(
    (r) =>
      (scope.source ? r.source === scope.source : true) &&
      (scope.band ? ratingBand(r.rating) === scope.band : true),
  );
  list = seededShuffle(list, seed);
  return (scope.limit ? list.slice(0, scope.limit) : list).map((r) => ({
    id: r.id,
    text: r.text,
  }));
}

export async function ensureJourneyRun(
  db: Db,
  model: string,
  scope: JourneyScope,
): Promise<string> {
  const [existing] = await db
    .select({ id: journeyRuns.id })
    .from(journeyRuns)
    .where(eq(journeyRuns.status, "draft"))
    .limit(1);
  if (existing) {
    // An untouched draft takes the model chosen now, so the run always records the model that tagged it.
    const [tagged] = await db
      .select({ id: journeyTags.id })
      .from(journeyTags)
      .where(eq(journeyTags.journeyRunId, existing.id))
      .limit(1);
    if (!tagged)
      await db
        .update(journeyRuns)
        .set({ model, scope })
        .where(eq(journeyRuns.id, existing.id));
    return existing.id;
  }
  const [created] = await db
    .insert(journeyRuns)
    .values({ promptVersion: JOURNEY_VERSION, model, scope })
    .returning({ id: journeyRuns.id });
  return created.id;
}

export type TagOutcome = {
  status: "complete" | "paused";
  stored: number;
  failed: number;
  resumeAt?: Date | null;
};

export async function runJourneyTagging(
  db: Db,
  runner: LlmRunner,
  params: { model: string; journeyRunId: string; batchSize: number },
  pending: PendingJourneyItem[],
  onProgress: (m: string) => void,
): Promise<TagOutcome> {
  const system = readFileSync("prompts/journey.v1.md", "utf8").replace(
    "{{STEPS}}",
    stepsForPrompt(),
  );
  let stored = 0;
  let failed = 0;
  for (let i = 0; i < pending.length; i += params.batchSize) {
    const batch = pending.slice(i, i + params.batchSize);
    try {
      const res = await runner.run({
        model: params.model,
        system,
        user: batch
          .map((b, j) => `[${j + 1}] ${b.text.slice(0, MAX_ITEM_CHARS)}`)
          .join("\n\n"),
        schemaName: "journey_tags",
        jsonSchema: journeyBatchJsonSchema(),
        maxCompletionTokens: 320 * batch.length + 500,
      });
      const entries = ((JSON.parse(res.content) as { items?: unknown[] })
        .items ?? []) as { n?: number }[];
      for (const entry of entries) {
        const item =
          typeof entry.n === "number" ? batch[entry.n - 1] : undefined;
        if (!item) continue;
        const v = validateJourneyEntry(entry, item.text);
        if (!v.ok) {
          failed += 1;
          continue;
        }
        await withDbRetry(() =>
          db
            .insert(journeyTags)
            .values({
              journeyRunId: params.journeyRunId,
              itemId: item.id,
              primaryStep: v.value.primary_step,
              secondarySteps: v.value.secondary_steps,
              experience: v.value.experience,
              userStageHint: v.value.user_stage_hint,
              sentiment: v.value.sentiment,
              evidenceQuote: v.value.evidence_quote,
              evidenceQuoteEn: v.value.evidence_quote_en,
              confidence: v.value.confidence,
              reasoning: v.value.reasoning,
            })
            .onConflictDoNothing(),
        );
        stored += 1;
      }
      onProgress(
        `batch ${i / params.batchSize + 1}: total stored ${stored}, failed ${failed}`,
      );
    } catch (error) {
      if (error instanceof QuotaExhaustedError) {
        await db
          .update(journeyRuns)
          .set({ pausedUntil: error.resumeAt })
          .where(eq(journeyRuns.id, params.journeyRunId));
        return { status: "paused", stored, failed, resumeAt: error.resumeAt };
      }
      if (
        error instanceof TransientLlmError ||
        error instanceof FatalLlmError
      ) {
        failed += batch.length;
        onProgress(`batch ${i / params.batchSize + 1}: FAILED (${error.name})`);
        continue;
      }
      throw error;
    }
  }
  return { status: "complete", stored, failed };
}
