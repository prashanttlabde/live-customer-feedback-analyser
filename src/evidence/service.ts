import { and, eq, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import {
  aggregates,
  classifications,
  corrections,
  goldenSet,
  items,
  runs,
} from "@/db/schema";
import { getVisibleRun } from "@/lib/visible-run";
import { evidenceMarkdown, type EvidenceInput } from "./export";
import { compareGolden, GOLDEN_SIZE, isRevealed } from "./golden";

export const GOLDEN_SEED = 20261201;

export async function addCorrection(
  db: Db,
  input: {
    itemId: string;
    correctedOutput: Record<string, unknown>;
    reason: string;
  },
): Promise<void> {
  const run = await getVisibleRun(db, "admin");
  if (!run) throw new Error("No run to correct");
  const [ai] = await db
    .select()
    .from(classifications)
    .where(
      and(
        eq(classifications.itemId, input.itemId),
        eq(classifications.promptVersion, run.promptVersion),
        eq(classifications.themesVersion, run.themesVersion),
        eq(classifications.model, run.model),
      ),
    );
  if (!ai)
    throw new Error("That item has no classification in the current run");
  await db.insert(corrections).values({
    itemId: input.itemId,
    aiOutput: {
      category: ai.category,
      repeat_signal: ai.repeatSignal,
      themes: ai.themes,
      journey_stage: ai.journeyStage,
      evidence_quote: ai.evidenceQuote,
    },
    correctedOutput: input.correctedOutput,
    reason: input.reason,
  });
}

/** Gathers every number for the Evidence Log from the database. */
export async function buildEvidenceInput(db: Db): Promise<EvidenceInput> {
  const run = await getVisibleRun(db, "admin");
  const [runRow] = run
    ? await db.select().from(runs).where(eq(runs.id, run.id))
    : [];

  const perSource = await db.execute(sql`
    select s.name, s.type, s.access_method as access, i.voice::text as voice,
           count(*)::int as collected,
           count(*) filter (where i.in_scope_india)::int as kept,
           count(*) filter (where not i.in_scope_india)::int as excluded,
           count(c.id) filter (where i.in_scope_india and ${run ? sql`c.prompt_version = ${run.promptVersion} and c.themes_version = ${run.themesVersion} and c.model = ${run.model}` : sql`false`})::int as analysed
    from items i
    join sources s on s.id = i.source_id
    left join classifications c on c.item_id = i.id
    where not i.is_demo
    group by s.name, s.type, s.access_method, i.voice order by collected desc`);

  const goldenRows = await db
    .select()
    .from(goldenSet)
    .where(eq(goldenSet.seed, GOLDEN_SEED));
  const labelled = goldenRows.filter((g) => g.submittedAt !== null).length;
  let summary: EvidenceInput["golden"]["summary"] = null;
  let failures: EvidenceInput["golden"]["failures"] = [];
  if (run && labelled === GOLDEN_SIZE && (await isRevealed(db, run))) {
    const cmp = await compareGolden(db, GOLDEN_SEED, run);
    summary = cmp.summary;
    const notes = new Map(
      goldenRows.map((g) => [
        g.itemId,
        (g.adminLabels as { failureNote?: string } | null)?.failureNote ?? null,
      ]),
    );
    failures = cmp.disagreements.map((d) => ({
      ...d,
      note: notes.get(d.itemId) ?? null,
    }));
  }
  const corr = await db.select().from(corrections);
  const customerSources = perSource.rows;
  const summarisedCount = customerSources.filter((r) =>
    /summarised/i.test(String(r.name)),
  ).length;

  const [discovery] = run
    ? await db
        .select()
        .from(aggregates)
        .where(
          and(
            eq(aggregates.runId, run.id),
            eq(aggregates.viewKey, "unmet:candidates"),
          ),
        )
    : [];
  const unmet = discovery?.payload as
    { phrases?: number; candidates?: unknown[] } | undefined;

  return {
    generatedAt: new Date().toISOString().slice(0, 10),
    runId: run?.id ?? null,
    runStatus: runRow?.status ?? null,
    promptVersions: (runRow?.promptVersions as Record<string, string>) ?? {},
    models: (runRow?.models as Record<string, string>) ?? {},
    themesVersion: runRow?.themesVersion ?? null,
    sources: customerSources.map((r) => ({
      name: String(r.name),
      type: String(r.type),
      access: String(r.access),
      voice: String(r.voice),
      collected: Number(r.collected),
      kept: Number(r.kept),
      excluded: Number(r.excluded),
      analysed: Number(r.analysed),
      verbatim: !/summarised/i.test(String(r.name)),
    })),
    golden: { size: labelled, summary, failures },
    corrections: corr.map((c) => ({
      itemId: c.itemId,
      aiOutput: c.aiOutput,
      correctedOutput: c.correctedOutput,
      reason: c.reason,
      date: c.correctedAt.toISOString().slice(0, 10),
    })),
    notes: [
      ...(unmet?.phrases
        ? [
            `Theme discovery: ${unmet.phrases} unmet-need phrases were grouped by code into ${unmet.candidates?.length ?? 0} keyword candidates. They map onto existing themes (support and refunds, punctuality, warranty and repair, pricing, rebooking the same professional), so no new theme was accepted and themes ${runRow?.themesVersion ?? "v1"} stands. Analyst decision; a new theme would need re-classification, which the free-tier quota did not allow.`,
          ]
        : []),
      "Public posts over-represent bad experiences, and customers who never came back leave no trace.",
      ...(summarisedCount > 0
        ? [
            `${summarisedCount} sources supplied paraphrased summaries, not verbatim text; they are labelled and excluded from the golden set.`,
          ]
        : []),
      "Some collected items were not classified because of free-tier model limits (see the Collected and Analysed columns).",
    ],
  };
}

export async function evidenceExport(db: Db): Promise<string> {
  return evidenceMarkdown(await buildEvidenceInput(db));
}

export async function countItems(db: Db): Promise<number> {
  const [r] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(items)
    .where(eq(items.isDemo, false));
  return r?.n ?? 0;
}
