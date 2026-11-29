const STOP = new Set([
  "a",
  "an",
  "the",
  "of",
  "to",
  "for",
  "and",
  "or",
  "in",
  "on",
  "at",
  "with",
  "no",
  "not",
  "is",
  "are",
  "be",
  "by",
  "from",
  "that",
  "this",
  "it",
  "its",
  "their",
  "they",
  "have",
  "has",
  "need",
  "needs",
  "more",
  "better",
  "clear",
]);

export function unmetKey(phrase: string): string {
  const words = phrase
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOP.has(w))
    .map((w) => (w.length > 4 && w.endsWith("s") ? w.slice(0, -1) : w));
  return [...new Set(words)].sort().join(" ");
}

export type UnmetGroup = { key: string; count: number; examples: string[] };

/** Groups free-text unmet-need phrases by normalised word set. Counts come from code, not the model. */
export function groupUnmetNeeds(
  phrases: string[],
  maxExamples = 3,
): UnmetGroup[] {
  const groups = new Map<string, UnmetGroup>();
  for (const phrase of phrases) {
    const key = unmetKey(phrase);
    if (key.length === 0) continue;
    const g = groups.get(key) ?? { key, count: 0, examples: [] };
    g.count += 1;
    if (g.examples.length < maxExamples && !g.examples.includes(phrase))
      g.examples.push(phrase);
    groups.set(key, g);
  }
  return [...groups.values()].sort(
    (a, b) => b.count - a.count || a.key.localeCompare(b.key),
  );
}

/** Merges groups that share a dominant keyword so near-duplicate phrasings roll up into candidate themes. */
export function candidateThemes(
  phrases: string[],
  minCount = 3,
): { keyword: string; count: number; examples: string[] }[] {
  const byKeyword = new Map<string, { count: number; examples: Set<string> }>();
  for (const phrase of phrases) {
    for (const word of new Set(unmetKey(phrase).split(" ").filter(Boolean))) {
      const entry = byKeyword.get(word) ?? {
        count: 0,
        examples: new Set<string>(),
      };
      entry.count += 1;
      if (entry.examples.size < 4) entry.examples.add(phrase);
      byKeyword.set(word, entry);
    }
  }
  return [...byKeyword]
    .filter(([, v]) => v.count >= minCount)
    .map(([keyword, v]) => ({
      keyword,
      count: v.count,
      examples: [...v.examples],
    }))
    .sort((a, b) => b.count - a.count || a.keyword.localeCompare(b.keyword));
}
