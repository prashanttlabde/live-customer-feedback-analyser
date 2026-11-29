import { sql } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "@/db/client";
import type { LlmProvider } from "@/lib/llm/types";
import type { VisibleRun } from "@/lib/visible-run";
import type { ThemeFile } from "@/lib/themes";

const STOP = new Set(
  "the a an of to in on for and or is are was were be do does did how what why when where who which that this it they them their with from about by as at not can could should would will i we you my our your have has had".split(
    " ",
  ),
);
export const MIN_EVIDENCE_ITEMS = 3;
const MAX_EVIDENCE = 8;

/** Content words from the question, safe to place inside a tsquery. */
export function queryTerms(question: string): string[] {
  const words = question.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? [];
  return [...new Set(words.filter((w) => !STOP.has(w)))].slice(0, 8);
}

export type Evidence = {
  label: string;
  itemId: string;
  source: string;
  publicUrl: string | null;
  quote: string;
  themes: string[];
  sentiment: number;
};

export async function retrieveEvidence(
  db: Db,
  run: VisibleRun,
  terms: string[],
): Promise<Evidence[]> {
  if (terms.length === 0) return [];
  const tsquery = terms.join(" | ");
  const res = await db.execute(sql`
    select i.id, s.name as source, i.public_url, c.evidence_quote, c.themes, c.sentiment,
           ts_rank(i.tsv, to_tsquery('simple', ${tsquery})) as rank
    from items i
    join classifications c on c.item_id = i.id
    join sources s on s.id = i.source_id
    where i.tsv @@ to_tsquery('simple', ${tsquery})
      and i.voice = 'customer' and not i.is_demo and i.in_scope_india
      and c.prompt_version = ${run.promptVersion}
      and c.themes_version = ${run.themesVersion}
      and c.model = ${run.model}
      and not (c.themes = array['T17']::text[])
    order by rank desc, c.confidence desc
    limit ${MAX_EVIDENCE}`);
  return res.rows.map((r, i) => ({
    label: `E${i + 1}`,
    itemId: String(r.id),
    source: String(r.source),
    publicUrl: r.public_url ? String(r.public_url) : null,
    quote: String(r.evidence_quote),
    themes: (r.themes as string[]) ?? [],
    sentiment: Number(r.sentiment),
  }));
}

export type ThemeCount = { code: string; label: string; count: number };

/** Theme counts among the retrieved evidence, computed by code. */
export function themeCounts(
  evidence: Evidence[],
  themes: ThemeFile,
): ThemeCount[] {
  const label = new Map(themes.themes.map((t) => [t.code, t.label]));
  const counts = new Map<string, number>();
  for (const e of evidence)
    for (const t of new Set(e.themes)) counts.set(t, (counts.get(t) ?? 0) + 1);
  return [...counts]
    .map(([code, count]) => ({ code, label: label.get(code) ?? code, count }))
    .sort((a, b) => b.count - a.count || a.code.localeCompare(b.code));
}

export type AskAnswer = {
  answer: string;
  sufficient: boolean;
  evidence: Evidence[];
  themes: ThemeCount[];
  limitations: string;
  tokens: number;
  composedByCode: boolean;
  /** Computed by code from how much evidence matched; retrieval-based answers are never rated high. */
  confidence: "low" | "medium";
};

const answerSchema = z.object({
  answer: z.string().min(1),
  enough_evidence: z.boolean(),
});
const JSON_SCHEMA = {
  type: "object",
  properties: {
    answer: { type: "string" },
    enough_evidence: { type: "boolean" },
  },
  required: ["answer", "enough_evidence"],
  additionalProperties: false,
} as const;

const LIMITATIONS =
  "Based on a small, non-random sample of public posts. Public posts over-represent bad experiences, and customers who never came back leave no trace. Treat this as a hypothesis, not proof.";

/** Numbers in the prose must come from the fact pack; anything else is rejected. */
export function numbersAreGrounded(
  answer: string,
  allowed: Set<string>,
): boolean {
  const found = answer.match(/\d+(?:\.\d+)?/g) ?? [];
  return found.every((n) => allowed.has(n) || /^E?\d$/.test(n));
}

export function composeFallback(
  question: string,
  evidence: Evidence[],
  counts: ThemeCount[],
): string {
  const top = counts
    .slice(0, 3)
    .map((c) => `${c.label} (${c.count} of ${evidence.length})`)
    .join("; ");
  return `Found ${evidence.length} stored posts related to "${question}". Most common themes among them: ${top}. See the quotes below for the customers' own words.`;
}

export async function answerQuestion(
  provider: LlmProvider,
  model: string,
  question: string,
  evidence: Evidence[],
  themes: ThemeFile,
): Promise<AskAnswer> {
  const counts = themeCounts(evidence, themes);
  if (evidence.length < MIN_EVIDENCE_ITEMS) {
    return {
      answer:
        "The stored data has too little evidence on this question to answer it. Try rephrasing, or ask about repeat bookings, rebooking, support, alternatives or unmet needs.",
      sufficient: false,
      evidence: [],
      themes: [],
      limitations: LIMITATIONS,
      tokens: 0,
      composedByCode: true,
      confidence: "low",
    };
  }
  const facts = [
    `Matching posts found: ${evidence.length}`,
    ...counts
      .slice(0, 5)
      .map(
        (c) =>
          `Theme ${c.label}: ${c.count} of ${evidence.length} matching posts`,
      ),
    ...evidence.map((e) => `${e.label} (${e.source}): "${e.quote}"`),
  ].join("\n");
  const allowed = new Set(facts.match(/\d+(?:\.\d+)?/g) ?? []);
  const system =
    "You answer a question about customers of Indian home-service apps using ONLY the facts and quotes provided. " +
    "Write at most 90 words. Do not use any number that is not in the facts. Cite evidence labels like [E1] after each claim. " +
    "If the facts do not answer the question, set enough_evidence to false and say so. Return JSON only.";
  const response = await provider.complete({
    model,
    system,
    user: `Question: ${question}\n\nFacts:\n${facts}`,
    schemaName: "ask_answer",
    jsonSchema: JSON_SCHEMA,
    maxCompletionTokens: 900,
  });
  const tokens = response.promptTokens + response.completionTokens;
  const parsed = answerSchema.safeParse(JSON.parse(response.content));
  const labels = new Set(evidence.map((e) => e.label));
  const cited = parsed.success
    ? [...parsed.data.answer.matchAll(/\[(E\d+)\]/g)].map((m) => m[1])
    : [];
  const valid =
    parsed.success &&
    parsed.data.enough_evidence &&
    cited.length > 0 &&
    cited.every((c) => labels.has(c)) &&
    numbersAreGrounded(parsed.data.answer, allowed);
  return {
    answer: valid
      ? (parsed.data as { answer: string }).answer
      : composeFallback(question, evidence, counts),
    sufficient: true,
    evidence,
    themes: counts,
    limitations: LIMITATIONS,
    tokens,
    composedByCode: !valid,
    confidence: evidence.length >= 6 ? "medium" : "low",
  };
}
