import { eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { items } from "@/db/schema";
import { scrubPii } from "@/lib/pii";
import { dedupeHash } from "@/lib/text";

/**
 * `pipeline:clean`: re-applies the current scrub rules to stored items.
 * Idempotent; reports how many rows changed or collided with an existing hash.
 */
export async function rescrubStoredItems(
  db: Db,
): Promise<{ scanned: number; changed: number; collisions: number }> {
  const rows = await db.select({ id: items.id, text: items.text }).from(items);
  let changed = 0;
  let collisions = 0;
  for (const row of rows) {
    const scrubbed = scrubPii(row.text);
    if (scrubbed === row.text) continue;
    try {
      await db
        .update(items)
        .set({ text: scrubbed, dedupeHash: dedupeHash(scrubbed) })
        .where(eq(items.id, row.id));
      changed += 1;
    } catch {
      collisions += 1;
    }
  }
  return { scanned: rows.length, changed, collisions };
}
