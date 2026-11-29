import { and, desc, eq } from "drizzle-orm";
import { cache } from "react";
import { getDb, type Db } from "@/db/client";
import { withDbRetry } from "@/db/retry";
import { classifications, items, sources } from "@/db/schema";
import { journeyRuns, journeyTags } from "@/db/journey-schema";
import { getAppMode, type AppMode } from "@/lib/config";
import { getVisibleRun } from "@/lib/visible-run";
import type { TaggedItem } from "./analysis";

export type JourneyRunInfo = {
  id: string;
  status: "draft" | "approved";
  promptVersion: string;
  model: string;
};

/** Approved journey run for viewers; admins also see the working draft. Returns null if the module has no data. */
export async function getVisibleJourneyRun(
  db: Db,
  mode: AppMode,
): Promise<JourneyRunInfo | null> {
  const [approved] = await db
    .select()
    .from(journeyRuns)
    .where(eq(journeyRuns.status, "approved"))
    .orderBy(desc(journeyRuns.approvedAt))
    .limit(1);
  const chosen =
    approved ??
    (mode === "admin"
      ? (
          await db
            .select()
            .from(journeyRuns)
            .orderBy(desc(journeyRuns.createdAt))
            .limit(1)
        )[0]
      : undefined);
  return chosen
    ? {
        id: chosen.id,
        status: chosen.status,
        promptVersion: chosen.promptVersion,
        model: chosen.model,
      }
    : null;
}

export type JourneyData = {
  run: JourneyRunInfo | null;
  tagged: TaggedItem[];
  offTopicSkipped: number;
};

/**
 * Tags joined to items and, read-only, to the main classification for themes and repeat signal.
 * If the journey tables do not exist or fail to load, the page shows an empty state; main pages are unaffected.
 */
export const loadJourney = cache(async (): Promise<JourneyData> => {
  try {
    const db = getDb();
    const mode = getAppMode();
    const run = await withDbRetry(() => getVisibleJourneyRun(db, mode), 2, 800);
    if (!run) return { run: null, tagged: [], offTopicSkipped: 0 };
    const main = await getVisibleRun(db, mode);
    const rows = await withDbRetry(() =>
      db
        .select({
          tag: journeyTags,
          item: items,
          source: sources.name,
          cls: classifications,
        })
        .from(journeyTags)
        .innerJoin(items, eq(items.id, journeyTags.itemId))
        .innerJoin(sources, eq(sources.id, items.sourceId))
        .leftJoin(
          classifications,
          and(
            eq(classifications.itemId, items.id),
            main
              ? eq(classifications.promptVersion, main.promptVersion)
              : undefined,
            main
              ? eq(classifications.themesVersion, main.themesVersion)
              : undefined,
            main ? eq(classifications.model, main.model) : undefined,
          ),
        )
        .where(
          and(
            eq(journeyTags.journeyRunId, run.id),
            eq(items.isDemo, false),
            eq(items.inScopeIndia, true),
            eq(items.voice, "customer"),
          ),
        ),
    );
    const tagged: TaggedItem[] = rows.map(({ tag, item, source, cls }) => ({
      itemId: item.id,
      source,
      rating: item.rating,
      postedAt: item.postedAt,
      category: cls?.category ?? "unknown",
      city: cls?.city ?? null,
      householdType: cls?.householdType ?? "unknown",
      repeatSignal: cls?.repeatSignal ?? "unclear",
      themes: cls?.themes ?? [],
      primaryStep: tag.primaryStep,
      secondarySteps: tag.secondarySteps,
      experience: tag.experience,
      userStageHint: tag.userStageHint,
      sentiment: tag.sentiment,
      evidenceQuote: tag.evidenceQuote,
      confidence: tag.confidence,
    }));
    return { run, tagged, offTopicSkipped: 0 };
  } catch {
    return { run: null, tagged: [], offTopicSkipped: 0 };
  }
});
