import { z } from "zod";

export const CATEGORIES = [
  "cleaning",
  "ac",
  "salon_women",
  "salon_men",
  "massage",
  "plumbing_electrical_carpentry",
  "pest_control",
  "appliance_repair",
  "ro_water",
  "painting",
  "native",
  "instahelp",
  "multiple",
  "unknown",
] as const;
export const JOURNEY_STAGES = [
  "discovery",
  "booking",
  "pre_service",
  "service",
  "post_service",
  "re_need",
  "rebooking",
  "switching",
  "unknown",
] as const;
export const REPEAT_SIGNALS = [
  "repeated",
  "intends_to_repeat",
  "lapsed",
  "switched_away",
  "unclear",
] as const;
export const ALTERNATIVES = [
  "local_provider",
  "neighbour",
  "family",
  "whatsapp_group",
  "other_app",
  "diy",
  "professional_direct",
  "none_mentioned",
] as const;
export const HOUSEHOLD_TYPES = [
  "single",
  "couple",
  "family_with_children",
  "family_with_elderly",
  "shared_or_pg",
  "unknown",
] as const;
export const DISCOVERY_CHANNELS = [
  "ad",
  "friend_or_family",
  "google_search",
  "app_store",
  "society_group_or_neighbour",
  "social_media",
  "other",
  "unknown",
] as const;

const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;

/** Per-item classification. Shape and enums follow the brief, section 6.2. */
export const classificationSchema = z.object({
  category: z.enum(CATEGORIES),
  journey_stage: z.enum(JOURNEY_STAGES),
  repeat_signal: z.enum(REPEAT_SIGNALS),
  themes: z
    .array(z.string().regex(/^T\d{2}$/))
    .min(1)
    .max(3),
  post_service_expectation: z
    .string()
    .nullable()
    .refine((s) => s === null || words(s) <= 20, "max 20 words"),
  need_trigger: z.string().nullable(),
  alternatives_used: z.array(z.enum(ALTERNATIVES)).min(1),
  reason_in_own_words: z
    .string()
    .nullable()
    .refine((s) => s === null || words(s) <= 25, "max 25 words"),
  unmet_need: z.string().nullable(),
  rebooking_was_redo_or_refund: z.boolean().nullable(),
  nothing_went_wrong_but_no_rebook: z.boolean(),
  is_demand_side_post: z.boolean(),
  city: z.string().nullable(),
  household_type: z.enum(HOUSEHOLD_TYPES),
  discovery_channel: z.enum(DISCOVERY_CHANNELS),
  sentiment: z.number().int().min(-2).max(2),
  evidence_quote: z
    .string()
    .min(1)
    .refine((s) => words(s) <= 20, "max 20 words"),
  evidence_quote_en: z.string().nullable(),
  reasoning: z.string().min(1),
  confidence: z.number().int().min(1).max(5),
});

export type Classification = z.infer<typeof classificationSchema>;

function clampWords(value: unknown, max: number): unknown {
  if (typeof value !== "string") return value;
  const parts = value.trim().split(/\s+/);
  return parts.length <= max ? value : parts.slice(0, max).join(" ");
}

/**
 * Over-long quotes are cut to their first words. A prefix of a verbatim quote is still verbatim,
 * so this saves a repair request without weakening the substring check.
 */
export function clampQuoteFields(entry: unknown): unknown {
  if (!entry || typeof entry !== "object") return entry;
  const e = entry as Record<string, unknown>;
  return {
    ...e,
    evidence_quote: clampWords(e.evidence_quote, 20),
    reason_in_own_words: clampWords(e.reason_in_own_words, 25),
  };
}

/** Normalises whitespace so a quote that differs only in spacing still matches. */
const squash = (s: string) => s.replace(/\s+/g, " ").trim();

/** The evidence quote must be an exact substring of the stored item text. */
export function quoteIsVerbatim(quote: string, itemText: string): boolean {
  return itemText.includes(quote) || squash(itemText).includes(squash(quote));
}

const tokenKey = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

/**
 * When the model paraphrases its quote, finds the window of the item text (max 20 words) that best covers
 * the quote's words and returns it verbatim. Returns null when overlap is too low to trust.
 */
export function nearestVerbatimSpan(
  quote: string,
  itemText: string,
  minRecall = 0.6,
): string | null {
  const wanted = quote.split(/\s+/).map(tokenKey).filter(Boolean);
  if (wanted.length === 0) return null;
  const tokens = [...itemText.matchAll(/\S+/g)].map((m) => ({
    start: m.index ?? 0,
    end: (m.index ?? 0) + m[0].length,
    key: tokenKey(m[0]),
  }));
  const width = Math.min(20, Math.max(wanted.length + 2, 4), tokens.length);
  const need = new Map<string, number>();
  for (const w of wanted) need.set(w, (need.get(w) ?? 0) + 1);
  let best = { score: 0, from: 0 };
  for (let from = 0; from + width <= tokens.length; from += 1) {
    const left = new Map(need);
    let score = 0;
    for (let k = from; k < from + width; k += 1) {
      const remaining = left.get(tokens[k].key) ?? 0;
      if (remaining > 0) {
        score += 1;
        left.set(tokens[k].key, remaining - 1);
      }
    }
    if (score > best.score) best = { score, from };
  }
  if (best.score / wanted.length < minRecall) return null;
  return itemText.slice(
    tokens[best.from].start,
    tokens[best.from + width - 1].end,
  );
}

/** Rules a valid classification must satisfy beyond the schema; returns the rule broken, if any. */
export function semanticProblem(
  c: Classification,
  itemText: string,
  validThemes: ReadonlySet<string>,
): string | null {
  if (!quoteIsVerbatim(c.evidence_quote, itemText)) {
    return "evidence_quote must be an exact substring of the item text";
  }
  const unknownTheme = c.themes.find((t) => !validThemes.has(t));
  if (unknownTheme) return `theme ${unknownTheme} is not in the theme list`;
  if (
    c.rebooking_was_redo_or_refund === true &&
    c.repeat_signal === "repeated"
  ) {
    return "a redo, warranty or refund booking is not a repeat: repeat_signal must not be 'repeated'";
  }
  return null;
}
