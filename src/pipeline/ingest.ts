import { eq, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { importBatches, items, sources } from "@/db/schema";
import { resolveMarket } from "@/lib/market";
import { cleanText, type Voice } from "./clean";
import type { RawItem } from "./raw-item";

export type IngestMethod = "api" | "csv" | "paste" | "doc";

export type IngestSummary = {
  batchId: string;
  received: number;
  kept: number;
  dropped: { empty: number; too_short: number; duplicate: number };
  /** Items stored but out of scope (non-India); kept in the database, excluded from analysis. */
  outOfScope: number;
};

export async function findSourceByName(db: Db, name: string) {
  const [row] = await db
    .select()
    .from(sources)
    .where(eq(sources.name, name))
    .limit(1);
  return row;
}

/**
 * Cleans every raw item (PII scrub first), then stores the survivors.
 * Idempotent: items whose dedupe hash already exists are counted as duplicates.
 */
export async function ingestItems(
  db: Db,
  params: {
    sourceId: string;
    voice: Voice;
    method: IngestMethod;
    fileName?: string;
    /** Market stated for the whole batch (country code or source label). Per-item `market` overrides it. */
    market?: string | null;
    raw: RawItem[];
    skippedRows?: number;
  },
): Promise<IngestSummary> {
  const dropped = {
    empty: params.skippedRows ?? 0,
    too_short: 0,
    duplicate: 0,
  };
  const rows: (typeof items.$inferInsert)[] = [];
  const seen = new Set<string>();

  const [batch] = await db
    .insert(importBatches)
    .values({
      sourceId: params.sourceId,
      method: params.method,
      fileName: params.fileName ?? null,
      market: params.market ?? null,
    })
    .returning({ id: importBatches.id });

  for (const raw of params.raw) {
    const cleaned = cleanText(raw.text);
    if (!cleaned.ok) {
      dropped[cleaned.reason] += 1;
      continue;
    }
    const { text, language, dedupeHash } = cleaned.value;
    if (seen.has(dedupeHash)) {
      dropped.duplicate += 1;
      continue;
    }
    seen.add(dedupeHash);
    const scope = resolveMarket({
      sourceMarket: raw.market ?? params.market,
      text,
    });
    rows.push({
      sourceId: params.sourceId,
      batchId: batch.id,
      externalId: raw.externalId,
      publicUrl: raw.publicUrl,
      text,
      rating: raw.rating,
      postedAt: raw.postedAt,
      voice: params.voice,
      dedupeHash,
      language,
      market: scope.market,
      marketMethod: scope.method,
      inScopeIndia: scope.inScopeIndia,
    });
  }

  let kept = 0;
  const CHUNK = 200;
  for (let i = 0; i < rows.length; i += CHUNK) {
    const inserted = await db
      .insert(items)
      .values(rows.slice(i, i + CHUNK))
      .onConflictDoNothing({ target: items.dedupeHash })
      .returning({ id: items.id });
    kept += inserted.length;
  }
  dropped.duplicate += rows.length - kept;

  await db
    .update(importBatches)
    .set({
      rowCount: params.raw.length + (params.skippedRows ?? 0),
      keptCount: kept,
      notes: JSON.stringify({ dropped }),
    })
    .where(eq(importBatches.id, batch.id));

  return {
    batchId: batch.id,
    received: params.raw.length,
    kept,
    dropped,
    outOfScope: rows.filter((r) => r.inScopeIndia === false).length,
  };
}

export async function addSource(
  db: Db,
  input: {
    type: string;
    name: string;
    urlOrId?: string;
    accessMethod: string;
    accessNote: string;
  },
) {
  const [row] = await db
    .insert(sources)
    .values({
      type: input.type,
      name: input.name,
      urlOrId: input.urlOrId ?? null,
      accessMethod: input.accessMethod,
      accessNote: input.accessNote,
      status: "active",
    })
    .returning();
  return row;
}

export async function listSources(db: Db) {
  return db
    .select()
    .from(sources)
    .where(sql`not ${sources.isDemo}`);
}
