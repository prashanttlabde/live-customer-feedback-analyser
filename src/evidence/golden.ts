import { and, eq, inArray, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import {
  classifications,
  goldenResults,
  goldenSet,
  items,
  sources,
} from "@/db/schema";
import { allocate, seededShuffle } from "@/lib/random";
import {
  compareItem,
  disagreements,
  summarise,
  type GoldenLabels,
  type ItemComparison,
} from "./agreement";

export const GOLDEN_SIZE = 20;
const SUMMARISED = /summarised/i;

export type RunSpec = {
  promptVersion: string;
  themesVersion: string;
  model: string;
};

/** Seeded sample spread across source types. Only verbatim, classified customer items are eligible. */
export async function generateGoldenSet(
  db: Db,
  run: RunSpec,
  seed: number,
): Promise<number> {
  // Idempotent and self-repairing: non-India items (excluded from all results) are removed from an
  // existing set, keeping every other hand label, and the set is topped back up with India items.
  const current = await db
    .select({
      id: goldenSet.id,
      itemId: goldenSet.itemId,
      inScope: items.inScopeIndia,
    })
    .from(goldenSet)
    .innerJoin(items, eq(items.id, goldenSet.itemId))
    .where(eq(goldenSet.seed, seed));
  const stale = current.filter((r) => !r.inScope).map((r) => r.id);
  if (stale.length > 0)
    await db.delete(goldenSet).where(inArray(goldenSet.id, stale));
  const keep = current.filter((r) => r.inScope);
  const needed = GOLDEN_SIZE - keep.length;
  if (needed <= 0) return keep.length;

  const rows = await db
    .select({ id: items.id, type: sources.type, source: sources.name })
    .from(classifications)
    .innerJoin(items, eq(items.id, classifications.itemId))
    .innerJoin(sources, eq(sources.id, items.sourceId))
    .where(
      and(
        eq(classifications.promptVersion, run.promptVersion),
        eq(classifications.themesVersion, run.themesVersion),
        eq(classifications.model, run.model),
        eq(items.voice, "customer"),
        eq(items.isDemo, false),
        eq(items.inScopeIndia, true),
        sql`not (${classifications.themes} = array['T17']::text[])`,
      ),
    );
  const taken = new Set(keep.map((r) => r.itemId));
  const eligible = rows.filter(
    (r) => !SUMMARISED.test(r.source) && !taken.has(r.id),
  );
  const byType = new Map<string, string[]>();
  for (const r of eligible)
    byType.set(r.type, [...(byType.get(r.type) ?? []), r.id]);
  const quota = allocate(
    Object.fromEntries([...byType].map(([k, v]) => [k, v.length])),
    needed,
    Math.min(2, needed),
  );
  const picked: string[] = [];
  for (const [type, ids] of byType)
    picked.push(...seededShuffle(ids, seed).slice(0, quota[type]));
  const chosen = seededShuffle(picked, seed + 1).slice(0, needed);
  if (chosen.length > 0)
    await db
      .insert(goldenSet)
      .values(chosen.map((itemId) => ({ seed, itemId })));
  return keep.length + chosen.length;
}

export type GoldenRow = {
  id: string;
  itemId: string;
  text: string;
  source: string;
  submitted: boolean;
};

export async function listGoldenRows(
  db: Db,
  seed: number,
): Promise<GoldenRow[]> {
  const rows = await db
    .select({
      id: goldenSet.id,
      itemId: goldenSet.itemId,
      text: items.text,
      source: sources.name,
      submittedAt: goldenSet.submittedAt,
    })
    .from(goldenSet)
    .innerJoin(items, eq(items.id, goldenSet.itemId))
    .innerJoin(sources, eq(sources.id, items.sourceId))
    .where(eq(goldenSet.seed, seed));
  return rows.map((r) => ({
    id: r.id,
    itemId: r.itemId,
    text: r.text,
    source: r.source,
    submitted: r.submittedAt !== null,
  }));
}

export async function saveGoldenLabels(
  db: Db,
  seed: number,
  itemId: string,
  labels: GoldenLabels,
): Promise<void> {
  await db
    .update(goldenSet)
    .set({ adminLabels: labels, submittedAt: new Date() })
    .where(and(eq(goldenSet.seed, seed), eq(goldenSet.itemId, itemId)));
}

export async function allSubmitted(db: Db, seed: number): Promise<boolean> {
  const rows = await listGoldenRows(db, seed);
  return rows.length === GOLDEN_SIZE && rows.every((r) => r.submitted);
}

export type RevealResult = {
  model: string;
  promptVersion: string;
  summary: ReturnType<typeof summarise>;
  comparisons: ItemComparison[];
  disagreements: ReturnType<typeof disagreements>;
};

/** Read-only comparison; refuses until all 20 labels are in, so engine output cannot influence the labels. */
export async function compareGolden(
  db: Db,
  seed: number,
  run: RunSpec,
): Promise<RevealResult> {
  if (!(await allSubmitted(db, seed)))
    throw new Error(`Label all ${GOLDEN_SIZE} items before revealing`);
  const gold = await db
    .select()
    .from(goldenSet)
    .where(eq(goldenSet.seed, seed));
  const ai = await db
    .select()
    .from(classifications)
    .where(
      and(
        inArray(
          classifications.itemId,
          gold.map((g) => g.itemId),
        ),
        eq(classifications.promptVersion, run.promptVersion),
        eq(classifications.themesVersion, run.themesVersion),
        eq(classifications.model, run.model),
      ),
    );
  const aiByItem = new Map(ai.map((a) => [a.itemId, a]));
  const comparisons = gold.flatMap((g) => {
    const a = aiByItem.get(g.itemId);
    const labels = g.adminLabels as GoldenLabels | null;
    return a && labels
      ? [
          compareItem(g.itemId, labels, {
            category: a.category,
            repeat_signal: a.repeatSignal,
            themes: a.themes,
          }),
        ]
      : [];
  });
  return {
    model: run.model,
    promptVersion: run.promptVersion,
    summary: summarise(comparisons),
    comparisons,
    disagreements: disagreements(comparisons),
  };
}

export async function isRevealed(db: Db, run: RunSpec): Promise<boolean> {
  const rows = await db
    .select({ id: goldenResults.id })
    .from(goldenResults)
    .where(
      and(
        eq(goldenResults.model, run.model),
        eq(goldenResults.promptVersion, run.promptVersion),
      ),
    )
    .limit(1);
  return rows.length > 0;
}

/** Stores agreement per model so a later model switch can be compared against this one. */
export async function revealAndCompare(
  db: Db,
  seed: number,
  run: RunSpec,
): Promise<RevealResult> {
  const result = await compareGolden(db, seed, run);
  await db
    .delete(goldenResults)
    .where(
      and(
        eq(goldenResults.model, run.model),
        eq(goldenResults.promptVersion, run.promptVersion),
      ),
    );
  for (const field of [
    "category",
    "repeat_signal",
    "top_theme",
    "themes_overlap",
  ] as const) {
    await db.insert(goldenResults).values({
      model: run.model,
      promptVersion: run.promptVersion,
      field,
      agreement: String(result.summary[field] ?? ""),
      itemDiffs: result.disagreements.filter((d) => d.field === field),
    });
  }
  return result;
}

export async function saveFailureNote(
  db: Db,
  seed: number,
  itemId: string,
  note: string,
): Promise<void> {
  const [row] = await db
    .select()
    .from(goldenSet)
    .where(and(eq(goldenSet.seed, seed), eq(goldenSet.itemId, itemId)));
  const labels = (row?.adminLabels ?? {}) as Record<string, unknown>;
  await db
    .update(goldenSet)
    .set({ adminLabels: { ...labels, failureNote: note } })
    .where(and(eq(goldenSet.seed, seed), eq(goldenSet.itemId, itemId)));
}
