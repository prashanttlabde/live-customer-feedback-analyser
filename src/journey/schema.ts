import { z } from "zod";
import { quoteIsVerbatim } from "@/schemas/classification";
import { STEP_CODES, UNASSIGNED } from "./steps";

const stepEnum = z
  .string()
  .refine((s) => s === UNASSIGNED || STEP_CODES.includes(s), "unknown step");
const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;

export const journeyTagSchema = z.object({
  primary_step: stepEnum,
  secondary_steps: z
    .array(
      stepEnum.refine(
        (s) => s !== UNASSIGNED,
        "secondary cannot be unassigned",
      ),
    )
    .max(2),
  experience: z.enum(["pain", "neutral", "delight", "mixed"]),
  user_stage_hint: z.enum(["new_user", "existing_user", "unknown"]),
  sentiment: z.number().int().min(-2).max(2),
  evidence_quote: z
    .string()
    .min(1)
    .refine((s) => words(s) <= 20, "max 20 words"),
  evidence_quote_en: z.string().nullable(),
  confidence: z.number().int().min(1).max(5),
  reasoning: z.string().min(1),
});

export type JourneyTag = z.infer<typeof journeyTagSchema>;

export const journeyBatchSchema = z.object({
  items: z.array(journeyTagSchema.extend({ n: z.number().int() })),
});

export function journeyBatchJsonSchema(): Record<string, unknown> {
  const steps = [...STEP_CODES, UNASSIGNED];
  const tag = {
    type: "object",
    properties: {
      n: { type: "integer" },
      primary_step: { type: "string", enum: steps },
      secondary_steps: {
        type: "array",
        items: { type: "string", enum: [...STEP_CODES] },
      },
      experience: {
        type: "string",
        enum: ["pain", "neutral", "delight", "mixed"],
      },
      user_stage_hint: {
        type: "string",
        enum: ["new_user", "existing_user", "unknown"],
      },
      sentiment: { type: "integer" },
      evidence_quote: { type: "string" },
      evidence_quote_en: { type: ["string", "null"] },
      confidence: { type: "integer" },
      reasoning: { type: "string" },
    },
    required: [
      "n",
      "primary_step",
      "secondary_steps",
      "experience",
      "user_stage_hint",
      "sentiment",
      "evidence_quote",
      "evidence_quote_en",
      "confidence",
      "reasoning",
    ],
    additionalProperties: false,
  };
  return {
    type: "object",
    properties: { items: { type: "array", items: tag } },
    required: ["items"],
    additionalProperties: false,
  };
}

/** Cuts an over-long quote to its first 20 words (a prefix of a verbatim quote is still verbatim). */
function clamp(entry: unknown): unknown {
  if (!entry || typeof entry !== "object") return entry;
  const e = entry as Record<string, unknown>;
  const q =
    typeof e.evidence_quote === "string"
      ? e.evidence_quote.trim().split(/\s+/)
      : null;
  return q && q.length > 20
    ? { ...e, evidence_quote: q.slice(0, 20).join(" ") }
    : e;
}

export function validateJourneyEntry(
  entry: unknown,
  itemText: string,
): { ok: true; value: JourneyTag } | { ok: false; problem: string } {
  const parsed = journeyTagSchema.safeParse(clamp(entry));
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return { ok: false, problem: `${issue.path.join(".")}: ${issue.message}` };
  }
  if (!quoteIsVerbatim(parsed.data.evidence_quote, itemText))
    return {
      ok: false,
      problem: "evidence_quote must be an exact substring of the item text",
    };
  return { ok: true, value: parsed.data };
}
