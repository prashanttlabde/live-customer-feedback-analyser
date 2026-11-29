import { and, eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { classifications, corrections } from "@/db/schema";
import { getVisibleRun } from "@/lib/visible-run";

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

/** Removes an item from the corrections log (the admin decides which corrections to keep). */
export async function removeCorrection(
  db: Db,
  itemId: string,
): Promise<number> {
  const removed = await db
    .delete(corrections)
    .where(eq(corrections.itemId, itemId))
    .returning({ id: corrections.id });
  return removed.length;
}
