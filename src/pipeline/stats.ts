import { sql } from "drizzle-orm";
import type { Db } from "@/db/client";

export type CollectionStats = {
  /** collected = all stored items; kept = in scope for India; excluded = stored but non-India. */
  perSource: {
    source: string;
    voice: string;
    collected: number;
    kept: number;
    excluded: number;
  }[];
  totals: { collected: number; kept: number; excluded: number };
  perRatingBand: { band: string; items: number }[];
  dateRange: { from: string | null; to: string | null };
  keptShare: { received: number; kept: number; share: number | null };
};

/** FR-9 numbers. Demo rows are excluded everywhere. */
export async function collectionStats(db: Db): Promise<CollectionStats> {
  const perSource = await db.execute(sql`
    select s.name as source, i.voice::text as voice, count(*)::int as collected,
           count(*) filter (where i.in_scope_india)::int as kept,
           count(*) filter (where not i.in_scope_india)::int as excluded
    from items i join sources s on s.id = i.source_id
    where not i.is_demo group by s.name, i.voice order by collected desc`);
  const perBand = await db.execute(sql`
    select case when rating is null then 'no rating'
                when rating <= 2 then '1-2 stars'
                when rating = 3 then '3 stars'
                else '4-5 stars' end as band, count(*)::int as items
    from items where not is_demo and in_scope_india group by 1 order by 1`);
  const range = await db.execute(sql`
    select min(posted_at) as from_date, max(posted_at) as to_date
    from items where not is_demo and in_scope_india`);
  const batches = await db.execute(sql`
    select coalesce(sum(row_count),0)::int as received, coalesce(sum(kept_count),0)::int as kept
    from import_batches where not is_demo and kept_count > 0`);

  const received = Number(batches.rows[0]?.received ?? 0);
  const kept = Number(batches.rows[0]?.kept ?? 0);
  const iso = (v: unknown) =>
    v ? new Date(String(v)).toISOString().slice(0, 10) : null;

  return {
    perSource: perSource.rows.map((r) => ({
      source: String(r.source),
      voice: String(r.voice),
      collected: Number(r.collected),
      kept: Number(r.kept),
      excluded: Number(r.excluded),
    })),
    totals: {
      collected: perSource.rows.reduce((s, r) => s + Number(r.collected), 0),
      kept: perSource.rows.reduce((s, r) => s + Number(r.kept), 0),
      excluded: perSource.rows.reduce((s, r) => s + Number(r.excluded), 0),
    },
    perRatingBand: perBand.rows.map((r) => ({
      band: String(r.band),
      items: Number(r.items),
    })),
    dateRange: {
      from: iso(range.rows[0]?.from_date),
      to: iso(range.rows[0]?.to_date),
    },
    keptShare: {
      received,
      kept,
      share: received === 0 ? null : kept / received,
    },
  };
}
