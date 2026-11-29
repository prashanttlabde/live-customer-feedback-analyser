import type { LoadedClassification } from "./load";
import { ratingBand } from "./types";

export type Filters = {
  themes: string[];
  source: string | null;
  band: string | null;
  category: string | null;
  city: string | null;
  household: string | null;
  channel: string | null;
  repeat: string | null;
  from: string | null;
  to: string | null;
  includeInstahelp: boolean;
};

type Raw = Record<string, string | string[] | undefined>;

const one = (v: string | string[] | undefined): string | null => {
  const s = Array.isArray(v) ? v[0] : v;
  return s && s.trim().length > 0 ? s.trim().slice(0, 120) : null;
};

const dateOrNull = (v: string | null) =>
  v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;

export function parseFilters(raw: Raw): Filters {
  const themes = (
    Array.isArray(raw.themes) ? raw.themes : raw.themes ? [raw.themes] : []
  ).filter((t) => /^T\d{2}$/.test(t));
  return {
    themes,
    source: one(raw.source),
    band: one(raw.band),
    category: one(raw.category),
    city: one(raw.city),
    household: one(raw.household),
    channel: one(raw.channel),
    repeat: one(raw.repeat),
    from: dateOrNull(one(raw.from)),
    to: dateOrNull(one(raw.to)),
    includeInstahelp: one(raw.instahelp) === "1",
  };
}

/** Row filters only; the theme list chooses which themes to display, not which rows to keep. */
export function applyFilters<T extends LoadedClassification>(
  items: T[],
  f: Filters,
): T[] {
  return items.filter((i) => {
    if (f.source && i.source !== f.source) return false;
    if (f.band && ratingBand(i.rating) !== f.band) return false;
    if (f.category && i.category !== f.category) return false;
    if (f.city && (i.city ?? "unknown") !== f.city) return false;
    if (f.household && i.householdType !== f.household) return false;
    if (f.channel && i.discoveryChannel !== f.channel) return false;
    if (f.repeat && i.repeatSignal !== f.repeat) return false;
    const day = i.postedAt ? i.postedAt.toISOString().slice(0, 10) : null;
    if (f.from && (!day || day < f.from)) return false;
    if (f.to && (!day || day > f.to)) return false;
    return true;
  });
}

export function distinct(
  items: LoadedClassification[],
  pick: (i: LoadedClassification) => string | null,
): string[] {
  return [
    ...new Set(items.map(pick).filter((v): v is string => Boolean(v))),
  ].sort();
}
