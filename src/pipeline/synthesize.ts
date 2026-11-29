import { and, eq } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "@/db/client";
import { answers } from "@/db/schema";
import type { LoadedClassification } from "@/analysis/load";
import type { LlmRunner } from "@/lib/llm/runner";
import type { ThemeFile } from "@/lib/themes";
import { numbersAreGrounded } from "./ask";
import {
  buildFactPack,
  factPackText,
  QUESTIONS,
  type FactPack,
} from "./factpacks";

const schema = z.object({ answer: z.string().min(1) });
const JSON_SCHEMA = {
  type: "object",
  properties: { answer: { type: "string" } },
  required: ["answer"],
  additionalProperties: false,
} as const;

const SYSTEM =
  "You summarise research findings about customers of Indian home-service apps. Use ONLY the fact lines provided. " +
  "Write at most 130 words in plain English. Do not use any number that is not in the fact lines. " +
  "Call the units 'items' or 'posts', never 'respondents', 'participants' or 'customers surveyed'. " +
  "Never say 'none', 'no items' or 'no one' about a measure unless its fact line says 0. If several measures are listed, mention every one whose count is above 0 (for example '1 of 214 items') and say 'none' only for those at 0. " +
  "Say 'insufficient data' only for a measure whose fact line says insufficient data; otherwise report the figures you are given. " +
  "Do not invent quotes. Do not claim causes the facts do not show. Return JSON only.";

/** Prose is checked against the fact pack; if it adds numbers, code writes a plain summary instead. */
export function composeFromFacts(pack: FactPack): string {
  const top = pack.stats.filter((s) => s.share !== null).slice(0, 3);
  const parts = top.map((s) => `${s.label}: ${s.k} of ${s.n} items`);
  return parts.length > 0
    ? `Key figures: ${parts.join("; ")}. See the quotes and limitations below.`
    : "Insufficient data to answer this question from the analysed items.";
}

export async function synthesizeAnswer(
  runner: LlmRunner,
  model: string,
  questionNo: number,
  pack: FactPack,
): Promise<{ answer: string; composedByCode: boolean }> {
  const facts = factPackText(pack);
  const response = await runner.run({
    model,
    system: SYSTEM,
    user: `Question: ${QUESTIONS[questionNo - 1]}\n\nFact lines:\n${facts}`,
    schemaName: "synth_answer",
    jsonSchema: JSON_SCHEMA,
    maxCompletionTokens: 900,
  });
  const parsed = schema.safeParse(JSON.parse(response.content));
  const allowed = new Set(facts.match(/\d+(?:\.\d+)?/g) ?? []);
  if (parsed.success && numbersAreGrounded(parsed.data.answer, allowed)) {
    return { answer: parsed.data.answer, composedByCode: false };
  }
  return { answer: composeFromFacts(pack), composedByCode: true };
}

export async function synthesizeAll(
  db: Db,
  runner: LlmRunner,
  params: {
    runId: string;
    model: string;
    themes: ThemeFile;
    data: LoadedClassification[];
    minN: number;
  },
): Promise<void> {
  for (let q = 1; q <= QUESTIONS.length; q += 1) {
    const pack = buildFactPack(q, params.data, params.themes, params.minN);
    const { answer, composedByCode } = await synthesizeAnswer(
      runner,
      params.model,
      q,
      pack,
    );
    const answerJson = {
      question: QUESTIONS[q - 1],
      answer,
      composedByCode,
      ...pack,
    };
    await db
      .delete(answers)
      .where(and(eq(answers.runId, params.runId), eq(answers.questionNo, q)));
    await db.insert(answers).values({
      runId: params.runId,
      questionNo: q,
      answerJson,
      status: "draft",
    });
  }
}
