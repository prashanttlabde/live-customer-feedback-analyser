import { readFileSync } from "node:fs";
import { z } from "zod";
import type { LlmRunner } from "@/lib/llm/runner";
import { loadThemes, themeListForPrompt } from "@/lib/themes";
import { quoteIsVerbatim } from "@/schemas/classification";
import type { FieldKey, GoldenLabels } from "./agreement";

export const DRAFT_PROMPT_VERSION = "golden-note.v1";
export const FAILURE_TYPES = [
  "focused_on_wrong_part",
  "ambiguous_text",
  "taxonomy_gap",
  "over_inference",
  "language_or_tone",
  "human_label_likely_wrong",
  "unclear",
] as const;
export type FailureType = (typeof FAILURE_TYPES)[number];

export const draftSchema = z.object({
  failure_type: z.enum(FAILURE_TYPES),
  note: z.string().trim().min(1).max(700),
});
export type Draft = z.infer<typeof draftSchema>;

const JSON_SCHEMA = {
  type: "object",
  properties: {
    failure_type: { type: "string", enum: [...FAILURE_TYPES] },
    note: { type: "string" },
  },
  required: ["failure_type", "note"],
  additionalProperties: false,
} as const;

/** Phrases the note puts in double quotes (straight or curly). */
export function quotedPhrases(note: string): string[] {
  return [...note.matchAll(/"([^"]+)"|“([^”]+)”/g)]
    .map((m) => (m[1] ?? m[2]).trim())
    .filter((p) => p.length > 0);
}

const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;

/** Returns the rule the note breaks, or null. Every quoted phrase must be verbatim in the review and at most 20 words. */
export function noteProblem(note: string, reviewText: string): string | null {
  for (const phrase of quotedPhrases(note)) {
    if (words(phrase) > 20)
      return `the quoted phrase "${phrase.slice(0, 40)}..." is longer than 20 words`;
    if (!quoteIsVerbatim(phrase, reviewText))
      return `the quoted phrase "${phrase.slice(0, 40)}" is not an exact substring of the review`;
  }
  return null;
}

export type MismatchInput = {
  reviewText: string;
  human: GoldenLabels;
  engine: GoldenLabels & { reasoning: string; evidenceQuote: string };
  mismatchedFields: FieldKey[];
};

function userMessage(input: MismatchInput): string {
  return [
    `Review text:\n"""${input.reviewText.slice(0, 1500)}"""`,
    `Human labels: category=${input.human.category}; repeat_signal=${input.human.repeat_signal}; themes (most important first)=${input.human.themes.join(", ")}`,
    `Classifier labels: category=${input.engine.category}; repeat_signal=${input.engine.repeat_signal}; themes (most important first)=${input.engine.themes.join(", ")}`,
    `Classifier reasoning: ${input.engine.reasoning}`,
    `Classifier evidence quote: "${input.engine.evidenceQuote}"`,
    `Fields that differ: ${input.mismatchedFields.join(", ")}`,
  ].join("\n\n");
}

export const FALLBACK: Draft = {
  failure_type: "unclear",
  note: "unclear: the AI could not produce a note grounded in the text. Please write this note yourself.",
};

/** One LLM call per item, one retry that states the broken rule. Falls back to an explicit "unclear" draft. */
export async function draftFailureNote(
  runner: LlmRunner,
  model: string,
  input: MismatchInput,
): Promise<{ draft: Draft; grounded: boolean }> {
  const system = readFileSync("prompts/golden-note.v1.md", "utf8").replace(
    "{{THEMES}}",
    themeListForPrompt(loadThemes()),
  );
  let user = userMessage(input);
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const res = await runner.run({
      model,
      system,
      user,
      schemaName: "golden_note",
      jsonSchema: JSON_SCHEMA,
      maxCompletionTokens: 900,
    });
    let problem: string | null;
    try {
      const parsed = draftSchema.safeParse(JSON.parse(res.content));
      problem = parsed.success
        ? noteProblem(parsed.data.note, input.reviewText)
        : "the response did not match the required JSON";
      if (parsed.success && problem === null)
        return { draft: parsed.data, grounded: true };
    } catch {
      problem = "the response was not valid JSON";
    }
    user = `${userMessage(input)}\n\nYour previous answer was rejected because ${problem}. Fix it and answer again. If unsure, use failure_type "unclear".`;
  }
  return { draft: FALLBACK, grounded: false };
}

export type NoteInfo = { failureType: string; note: string; status: string };
export type Candidate = {
  itemId: string;
  fields: FieldKey[];
  failureType: string;
  note: string;
};

const PRIORITY: Record<string, number> = {
  over_inference: 4,
  focused_on_wrong_part: 4,
  taxonomy_gap: 3,
  language_or_tone: 2,
  ambiguous_text: 1,
  unclear: 0,
};

/**
 * The most instructive mismatches: engine reasoning clearly wrong (over-inference, wrong focus) first, then
 * more mismatched fields. Items where the human label is likely wrong are never suggested.
 */
export function pickCorrectionCandidates(
  items: { itemId: string; fields: FieldKey[]; note: NoteInfo | null }[],
  max = 3,
): Candidate[] {
  return items
    .filter(
      (i): i is { itemId: string; fields: FieldKey[]; note: NoteInfo } =>
        i.note !== null &&
        i.fields.length > 0 &&
        i.note.failureType !== "human_label_likely_wrong",
    )
    .sort(
      (a, b) =>
        (PRIORITY[b.note.failureType] ?? 0) -
          (PRIORITY[a.note.failureType] ?? 0) ||
        b.fields.length - a.fields.length ||
        a.itemId.localeCompare(b.itemId),
    )
    .slice(0, max)
    .map((i) => ({
      itemId: i.itemId,
      fields: i.fields,
      failureType: i.note.failureType,
      note: i.note.note,
    }));
}
