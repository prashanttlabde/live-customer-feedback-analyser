import {
  dedupeHash,
  detectLanguage,
  normalizeText,
  wordCount,
  type Language,
} from "@/lib/text";
import { scrubPii } from "@/lib/pii";

export const MIN_WORDS = 5;

export type Voice = "customer" | "company";

export type CleanedText = {
  text: string;
  language: Language;
  dedupeHash: string;
};

export type CleanResult =
  | { ok: true; value: CleanedText }
  | { ok: false; reason: "empty" | "too_short" };

/** Scrub PII, normalise, drop items under five words, and compute the dedupe hash. */
export function cleanText(raw: string): CleanResult {
  const text = normalizeText(scrubPii(normalizeText(raw)));
  if (text.length === 0) return { ok: false, reason: "empty" };
  if (wordCount(text) < MIN_WORDS) return { ok: false, reason: "too_short" };
  return {
    ok: true,
    value: {
      text,
      language: detectLanguage(text),
      dedupeHash: dedupeHash(text),
    },
  };
}
