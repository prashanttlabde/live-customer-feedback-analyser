import { createHash } from "node:crypto";

const ZERO_WIDTH = /[​‌‍⁠﻿]/g;
const DEVANAGARI = /[ऀ-ॿ]/g;
const LATIN = /[A-Za-z]/g;
const HINGLISH_MARKERS = new Set([
  "hai",
  "nahi",
  "nahin",
  "kya",
  "bahut",
  "accha",
  "acha",
  "kaam",
  "aur",
  "mera",
  "mere",
  "tha",
  "thi",
  "bhi",
  "karo",
  "kar",
  "ho",
  "hua",
  "se",
  "ko",
  "ka",
  "ki",
  "ke",
  "par",
  "bohot",
  "paise",
  "wala",
  "waala",
]);

export function normalizeText(input: string): string {
  return input
    .normalize("NFC")
    .replace(ZERO_WIDTH, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function wordCount(text: string): number {
  const trimmed = text.trim();
  return trimmed.length === 0 ? 0 : trimmed.split(/\s+/).length;
}

export type Language = "en" | "hi" | "hinglish" | "other";

/** Lightweight script and marker heuristic; the classifier handles content in place. */
export function detectLanguage(text: string): Language {
  const dev = (text.match(DEVANAGARI) ?? []).length;
  const lat = (text.match(LATIN) ?? []).length;
  if (dev + lat === 0) return "other";
  if (dev > lat) return "hi";
  const words = text.toLowerCase().match(/[a-z]+/g) ?? [];
  const hits = words.filter((w) => HINGLISH_MARKERS.has(w)).length;
  if (dev > 0 || (words.length > 0 && hits / words.length >= 0.12 && hits >= 2))
    return "hinglish";
  return "en";
}

/** Case- and punctuation-insensitive hash so trivial re-posts collapse to one item. */
export function dedupeHash(text: string): string {
  const key = normalizeText(text)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, "");
  return createHash("sha256").update(key).digest("hex");
}
