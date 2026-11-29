import { and, eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { classifications, items, sources } from "@/db/schema";
import type { ClassifiedItem } from "./types";

export type LoadedClassification = ClassifiedItem & {
  evidenceQuote: string;
  unmetNeed: string | null;
  nothingWentWrongButNoRebook: boolean;
  isDemandSidePost: boolean;
  confidence: number;
  text: string;
};

/** All classifications for one prompt/themes/model, joined to their items. Demo rows are excluded in SQL. */
export async function loadClassified(
  db: Db,
  params: { promptVersion: string; themesVersion: string; model: string },
): Promise<LoadedClassification[]> {
  const rows = await db
    .select({
      itemId: items.id,
      source: sources.name,
      rating: items.rating,
      postedAt: items.postedAt,
      voice: items.voice,
      isDemo: items.isDemo,
      text: items.text,
      category: classifications.category,
      city: classifications.city,
      householdType: classifications.householdType,
      discoveryChannel: classifications.discoveryChannel,
      repeatSignal: classifications.repeatSignal,
      themes: classifications.themes,
      sentiment: classifications.sentiment,
      evidenceQuote: classifications.evidenceQuote,
      unmetNeed: classifications.unmetNeed,
      nothingWentWrongButNoRebook: classifications.nothingWentWrongButNoRebook,
      isDemandSidePost: classifications.isDemandSidePost,
      confidence: classifications.confidence,
    })
    .from(classifications)
    .innerJoin(items, eq(items.id, classifications.itemId))
    .innerJoin(sources, eq(sources.id, items.sourceId))
    .where(
      and(
        eq(classifications.promptVersion, params.promptVersion),
        eq(classifications.themesVersion, params.themesVersion),
        eq(classifications.model, params.model),
        eq(items.isDemo, false),
      ),
    );
  return rows;
}
