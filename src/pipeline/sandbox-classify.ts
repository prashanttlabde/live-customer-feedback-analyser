import { readFileSync } from "node:fs";
import { join } from "node:path";
import { scrubPii } from "@/lib/pii";
import type { LlmProvider } from "@/lib/llm/types";
import { loadThemes, themeListForPrompt } from "@/lib/themes";
import {
  classificationSchema,
  clampQuoteFields,
  nearestVerbatimSpan,
  quoteIsVerbatim,
  semanticProblem,
  type Classification,
} from "@/schemas/classification";
import { normalizeText } from "@/lib/text";
import { batchJsonSchema } from "./classify-schema";

export const MAX_SANDBOX_CHARS = 1000;

export type SandboxResult =
  | {
      ok: true;
      classification: Classification;
      firedThemes: { code: string; label: string }[];
      tokens: number;
      scrubbed: boolean;
    }
  | { ok: false; reason: "invalid_output"; detail: string; tokens: number };

/** Runs the same prompt and schema as the pipeline on one pasted text. Nothing is stored. */
export async function classifySandboxText(
  provider: LlmProvider,
  model: string,
  rawText: string,
  root = process.cwd(),
): Promise<SandboxResult> {
  const cleaned = normalizeText(scrubPii(normalizeText(rawText))).slice(
    0,
    MAX_SANDBOX_CHARS,
  );
  const themes = loadThemes(join(root, "prompts/themes.v1.json"));
  const system = readFileSync(
    join(root, "prompts/classify.v1.md"),
    "utf8",
  ).replace("{{THEMES}}", themeListForPrompt(themes));
  const response = await provider.complete({
    model,
    system,
    user: `[1] ${cleaned}`,
    schemaName: "classifications",
    jsonSchema: batchJsonSchema(themes.themes.map((t) => t.code)),
    maxCompletionTokens: 1400,
  });
  const tokens = response.promptTokens + response.completionTokens;
  try {
    const parsed = JSON.parse(response.content) as { items?: unknown[] };
    const parsedItem = classificationSchema.safeParse(
      clampQuoteFields(parsed.items?.[0]),
    );
    if (!parsedItem.success) {
      const issue = parsedItem.error.issues[0];
      return {
        ok: false,
        reason: "invalid_output",
        detail: `${issue.path.join(".")}: ${issue.message}`,
        tokens,
      };
    }
    let value = parsedItem.data;
    if (!quoteIsVerbatim(value.evidence_quote, cleaned)) {
      const span = nearestVerbatimSpan(value.evidence_quote, cleaned);
      if (span) value = { ...value, evidence_quote: span };
    }
    const valid = new Set(themes.themes.map((t) => t.code));
    const problem = semanticProblem(value, cleaned, valid);
    if (problem)
      return { ok: false, reason: "invalid_output", detail: problem, tokens };
    const label = new Map(themes.themes.map((t) => [t.code, t.label]));
    return {
      ok: true,
      classification: value,
      firedThemes: value.themes.map((code) => ({
        code,
        label: label.get(code) ?? code,
      })),
      tokens,
      scrubbed: cleaned !== normalizeText(rawText),
    };
  } catch {
    return {
      ok: false,
      reason: "invalid_output",
      detail: "response was not valid JSON",
      tokens,
    };
  }
}
