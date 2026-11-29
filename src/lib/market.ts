export type Market =
  "IN" | "AE" | "SA" | "AU" | "SG" | "US" | "GB" | "other" | "unknown";
export type MarketMethod = "source" | "heuristic";

export type MarketResolution = {
  market: Market;
  /** `source` when the source or batch states the market, `heuristic` when detected from the text, null when unknown. */
  method: MarketMethod | null;
  inScopeIndia: boolean;
};

const KNOWN: ReadonlySet<string> = new Set([
  "IN",
  "AE",
  "SA",
  "AU",
  "SG",
  "US",
  "GB",
]);

/** Maps a country code, region or free-text source label to a market. Unknown input yields `unknown`. */
export function normaliseMarket(value: string | null | undefined): Market {
  if (!value) return "unknown";
  const v = value.trim();
  if (v.length === 0) return "unknown";
  const upper = v.toUpperCase();
  if (KNOWN.has(upper)) return upper as Market;
  if (/^(india|indian)$/i.test(v)) return "IN";
  if (/other\s+markets?|^other$|non[-\s]?india/i.test(v)) return "other";
  if (/\(IN\)|\bindia(n)?\b/i.test(v)) return "IN";
  if (upper === "UAE" || /^(united arab emirates|dubai)$/i.test(v)) return "AE";
  if (/^(saudi|saudi arabia|ksa)$/i.test(v)) return "SA";
  if (/^(australia)$/i.test(v)) return "AU";
  if (/^(singapore)$/i.test(v)) return "SG";
  if (/^(usa|united states)$/i.test(v)) return "US";
  if (/^(uk|united kingdom)$/i.test(v)) return "GB";
  return /^[A-Za-z]{2}$/.test(v) ? "other" : "unknown";
}

type Signal = { market: Market; pattern: RegExp };

// Currency symbols and place words that point away from India. Order matters: first match wins.
const NON_INDIA_SIGNALS: readonly Signal[] = [
  {
    market: "SA",
    pattern:
      /(?:\b(?:SR|SAR)\s?\d)|(?:\d\s?(?:SR|SAR)\b)|\b(?:Riyadh|Jeddah|Dammam|Saudi|KSA)\b/,
  },
  {
    market: "AE",
    pattern:
      /\bAED\b|\bDhs?\b|\bDirhams?\b|\b(?:Dubai|Abu Dhabi|Sharjah|Ajman|UAE)\b/i,
  },
  {
    market: "AU",
    pattern: /\bAUD\b|\bA\$|\b(?:Sydney|Melbourne|Brisbane|Perth|Australia)\b/i,
  },
  { market: "SG", pattern: /\bSGD\b|\bS\$|\bSingapore\b/i },
  { market: "GB", pattern: /\bGBP\b|£|\b(?:London|United Kingdom)\b/i },
  { market: "US", pattern: /\bUSD\b|\bUS\$|\$\s?\d/ },
  {
    market: "other",
    pattern:
      /\b(?:Doha|Qatar|Amsterdam|Netherlands|Kuwait|Bahrain|Muscat|Oman)\b/i,
  },
];

/** Returns the market implied by a non-India currency or place word, or null when there is no such signal. */
export function detectNonIndiaMarket(text: string): Market | null {
  for (const s of NON_INDIA_SIGNALS) if (s.pattern.test(text)) return s.market;
  return null;
}

/**
 * Scope rule: an item is in scope for India only when its market is IN, or when the market is unknown
 * and no non-India signal is found in the text. A market stated by the source always wins over the text.
 */
export function resolveMarket(input: {
  sourceMarket?: string | null;
  text: string;
}): MarketResolution {
  const fromSource = normaliseMarket(input.sourceMarket);
  if (fromSource !== "unknown") {
    return {
      market: fromSource,
      method: "source",
      inScopeIndia: fromSource === "IN",
    };
  }
  const detected = detectNonIndiaMarket(input.text);
  if (detected)
    return { market: detected, method: "heuristic", inScopeIndia: false };
  return { market: "unknown", method: null, inScopeIndia: true };
}
