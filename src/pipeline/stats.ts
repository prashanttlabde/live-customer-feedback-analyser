import { sql } from "drizzle-orm";
import type { Db } from "@/db/client";

export type CollectionStats = {
  perSource: { source: string; voice: string; items: number }[];
  perRatingBand: { band: string; items: number }[];
  dateRange: { from: string | null; to: string | null };
  keptShare: { received: number; kept: number; share: number | null };
};

/** FR-9 numbers. Demo rows are excluded everywhere. */
export async function collectionStats(db: Db): Promise<CollectionStats> {
  const perSource = await db.execute(sql`
    select s.name as source, i.voice::text as voice, count(*)::int as items
    from items i join sources s on s.id = i.source_id
    where not i.is_demo group by s.name, i.voice order by items desc`);
  const perBand = await db.execute(sql`
    select case when rating is null then 'no rating'
                when rating <= 2 then '1-2 stars'
                when rating = 3 then '3 stars'
                else '4-5 stars' end as band, count(*)::int as items
    from items where not is_demo group by 1 order by 1`);
  const range = await db.execute(sql`
    select min(posted_at) as from_date, max(posted_at) as to_date
    from items where not is_demo`);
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
      items: Number(r.items),
    })),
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
