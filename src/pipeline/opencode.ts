import { and, eq } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "@/db/client";
import { items, sources } from "@/db/schema";
import type { LlmRunner } from "@/lib/llm/runner";
import { allocate, seededShuffle } from "@/lib/random";

const outputSchema = z.object({
  items: z.array(
    z.object({ n: z.number().int(), codes: z.array(z.string()).min(1).max(3) }),
  ),
});

const JSON_SCHEMA = {
  type: "object",
  properties: {
    items: {
      type: "array",
      items: {
        type: "object",
        properties: {
          n: { type: "integer" },
          codes: { type: "array", items: { type: "string" } },
        },
        required: ["n", "codes"],
        additionalProperties: false,
      },
    },
  },
  required: ["items"],
  additionalProperties: false,
} as const;

export type PilotItem = {
  id: string;
  source: string;
  rating: number | null;
  text: string;
};
export type PilotResult = { item: PilotItem; codes: string[] };

/** Seeded sample, proportional by source, customer voice only, demo excluded. */
export async function samplePilotItems(
  db: Db,
  total: number,
  seed: number,
): Promise<PilotItem[]> {
  const rows = await db
    .select({
      id: items.id,
      source: sources.name,
      rating: items.rating,
      text: items.text,
    })
    .from(items)
    .innerJoin(sources, eq(sources.id, items.sourceId))
    .where(and(eq(items.voice, "customer"), eq(items.isDemo, false)));
  const bySource = new Map<string, PilotItem[]>();
  for (const r of rows)
    bySource.set(r.source, [...(bySource.get(r.source) ?? []), r]);
  const sizes = Object.fromEntries(
    [...bySource].map(([k, v]) => [k, v.length]),
  );
  const quota = allocate(sizes, total, 5);
  const picked: PilotItem[] = [];
  for (const [source, list] of bySource) {
    picked.push(...seededShuffle(list, seed).slice(0, quota[source]));
  }
  return seededShuffle(picked, seed + 1);
}

export function normaliseCode(code: string): string {
  return code
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

export async function runOpenCoding(
  runner: LlmRunner,
  model: string,
  system: string,
  sample: PilotItem[],
  batchSize: number,
): Promise<PilotResult[]> {
  const results: PilotResult[] = [];
  for (let i = 0; i < sample.length; i += batchSize) {
    const batch = sample.slice(i, i + batchSize);
    const user = batch
      .map((it, j) => `[${j + 1}] ${it.text.slice(0, 600)}`)
      .join("\n\n");
    const response = await runner.run({
      model,
      system,
      user,
      schemaName: "open_codes",
      jsonSchema: JSON_SCHEMA,
      maxCompletionTokens: 2500,
    });
    const parsed = outputSchema.parse(JSON.parse(response.content));
    for (const entry of parsed.items) {
      const item = batch[entry.n - 1];
      if (item)
        results.push({
          item,
          codes: entry.codes.map(normaliseCode).filter((c) => c.length > 0),
        });
    }
  }
  return results;
}

export function codeFrequencies(results: PilotResult[]): [string, number][] {
  const counts = new Map<string, number>();
  for (const r of results)
    for (const c of new Set(r.codes)) counts.set(c, (counts.get(c) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}
