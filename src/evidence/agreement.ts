import { CATEGORIES, REPEAT_SIGNALS } from "@/schemas/classification";

export type GoldenLabels = {
  category: string;
  repeat_signal: string;
  themes: string[];
};

export type FieldKey =
  "category" | "repeat_signal" | "top_theme" | "themes_overlap";

export type ItemComparison = {
  itemId: string;
  category: boolean;
  repeat_signal: boolean;
  top_theme: boolean;
  /** Jaccard overlap of the two theme sets, 0 to 1. */
  themes_overlap: number;
  admin: GoldenLabels;
  ai: GoldenLabels;
};

export function jaccard(a: readonly string[], b: readonly string[]): number {
  const A = new Set(a);
  const B = new Set(b);
  if (A.size === 0 && B.size === 0) return 1;
  const inter = [...A].filter((x) => B.has(x)).length;
  return inter / new Set([...A, ...B]).size;
}

export function compareItem(
  itemId: string,
  admin: GoldenLabels,
  ai: GoldenLabels,
): ItemComparison {
  return {
    itemId,
    admin,
    ai,
    category: admin.category === ai.category,
    repeat_signal: admin.repeat_signal === ai.repeat_signal,
    top_theme: (admin.themes[0] ?? null) === (ai.themes[0] ?? null),
    themes_overlap: jaccard(admin.themes, ai.themes),
  };
}

export type AgreementSummary = Record<FieldKey, number | null> & { n: number };

/** Exact-match rate for category, repeat_signal and top theme; mean Jaccard overlap for the theme set. */
export function summarise(comparisons: ItemComparison[]): AgreementSummary {
  const n = comparisons.length;
  if (n === 0)
    return {
      n: 0,
      category: null,
      repeat_signal: null,
      top_theme: null,
      themes_overlap: null,
    };
  const rate = (pick: (c: ItemComparison) => boolean) =>
    comparisons.filter(pick).length / n;
  return {
    n,
    category: rate((c) => c.category),
    repeat_signal: rate((c) => c.repeat_signal),
    top_theme: rate((c) => c.top_theme),
    themes_overlap: comparisons.reduce((s, c) => s + c.themes_overlap, 0) / n,
  };
}

export type Disagreement = {
  itemId: string;
  field: FieldKey;
  admin: string;
  ai: string;
};

export function disagreements(comparisons: ItemComparison[]): Disagreement[] {
  return comparisons.flatMap((c) => {
    const out: Disagreement[] = [];
    if (!c.category)
      out.push({
        itemId: c.itemId,
        field: "category",
        admin: c.admin.category,
        ai: c.ai.category,
      });
    if (!c.repeat_signal)
      out.push({
        itemId: c.itemId,
        field: "repeat_signal",
        admin: c.admin.repeat_signal,
        ai: c.ai.repeat_signal,
      });
    if (!c.top_theme)
      out.push({
        itemId: c.itemId,
        field: "top_theme",
        admin: c.admin.themes[0] ?? "none",
        ai: c.ai.themes[0] ?? "none",
      });
    if (c.themes_overlap < 1)
      out.push({
        itemId: c.itemId,
        field: "themes_overlap",
        admin: c.admin.themes.join(", "),
        ai: c.ai.themes.join(", "),
      });
    return out;
  });
}

export function validLabels(
  labels: GoldenLabels,
  themeCodes: ReadonlySet<string>,
): string | null {
  if (!(CATEGORIES as readonly string[]).includes(labels.category))
    return "invalid category";
  if (!(REPEAT_SIGNALS as readonly string[]).includes(labels.repeat_signal))
    return "invalid repeat_signal";
  if (labels.themes.length < 1 || labels.themes.length > 3)
    return "choose 1 to 3 themes";
  if (labels.themes.some((t) => !themeCodes.has(t)))
    return "unknown theme code";
  return null;
}
