import { readdirSync, readFileSync } from "node:fs";
import { parseCsv } from "@/lib/csv";
import { normaliseMarket, resolveMarket } from "@/lib/market";
import { cleanText } from "@/pipeline/clean";
import { adminSql } from "./db-client";

/**
 * Assigns `market`, `market_method` and `in_scope_india` to items imported before the market filter existed.
 * Order of evidence: reviewer country from the original CSV (matched by text hash), then the source label,
 * then currency or place words in the text. Idempotent: it recomputes every item.
 */
type Row = Record<string, string>;

function loadCsv(prefix: string): Row[] {
  const file = readdirSync("docs").find(
    (f) => f.startsWith(prefix) && f.endsWith(".csv"),
  );
  if (!file) return [];
  const [header, ...rows] = parseCsv(readFileSync(`docs/${file}`, "utf8"));
  return rows.map((r) =>
    Object.fromEntries(header.map((h, i) => [h, r[i] ?? ""])),
  );
}

const hashOf = (text: string): string | null => {
  const c = cleanText(text);
  return c.ok ? c.value.dedupeHash : null;
};

/** Sources whose label does not state a market but whose original file is Indian (city column or India country). */
const INDIA_SOURCES = [
  /^Reddit \(summarised/,
  /^X \(summarised/,
  /^YouTube \(summarised/,
  /^Urban Company official posts/,
];

async function main() {
  const countryByHash = new Map<string, string>();
  const add = (text: string, country: string) => {
    const h = hashOf(text);
    if (h && country) countryByHash.set(h, country.trim());
  };
  for (const r of loadCsv("export_"))
    add(
      r["Title"] ? `${r["Title"]}. ${r["Review"]}` : r["Review"],
      r["Author Country"],
    );
  for (const r of loadCsv("Outscraper"))
    add(
      r["review_title"]
        ? `${r["review_title"]}. ${r["review_text"]}`
        : r["review_text"],
      r["author_country_code"],
    );
  for (const r of loadCsv("urban_company_trustpilot")) {
    if (r["Platform"] === "Trustpilot")
      add(r["Review summary"], r["Country/City"]);
  }
  console.log(`Reviewer countries recovered from CSVs: ${countryByHash.size}`);

  const sql = adminSql();
  const rows = (await sql`
    select i.id, i.text, i.dedupe_hash, s.name as source
    from items i join sources s on s.id = i.source_id where not i.is_demo`) as {
    id: string;
    text: string;
    dedupe_hash: string;
    source: string;
  }[];

  const groups = new Map<string, string[]>();
  const tally = new Map<string, number>();
  for (const r of rows) {
    const rowCountry = countryByHash.get(r.dedupe_hash);
    // YouTube comments come from a global audience: the source states no market, so the text decides.
    const statesNoMarket = /^YouTube comments/.test(r.source) && !rowCountry;
    const sourceMarket =
      rowCountry ??
      (INDIA_SOURCES.some((p) => p.test(r.source)) ? "IN" : r.source);
    const res = resolveMarket({
      sourceMarket:
        statesNoMarket || normaliseMarket(sourceMarket) === "unknown"
          ? null
          : sourceMarket,
      text: r.text,
    });
    const key = JSON.stringify([res.market, res.method, res.inScopeIndia]);
    groups.set(key, [...(groups.get(key) ?? []), r.id]);
    const label = `${res.market}/${res.method ?? "none"}/${res.inScopeIndia ? "in scope" : "out of scope"}`;
    tally.set(label, (tally.get(label) ?? 0) + 1);
  }
  for (const [key, ids] of groups) {
    const [market, method, inScope] = JSON.parse(key) as [
      string,
      string | null,
      boolean,
    ];
    for (let i = 0; i < ids.length; i += 500) {
      await sql.query(
        "update items set market = $1, market_method = $2, in_scope_india = $3 where id = any($4::uuid[])",
        [market, method, inScope, ids.slice(i, i + 500)],
      );
    }
  }
  console.log(
    [...tally]
      .sort((a, b) => b[1] - a[1])
      .map(([k, n]) => `${String(n).padStart(5)}  ${k}`)
      .join("\n"),
  );
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
