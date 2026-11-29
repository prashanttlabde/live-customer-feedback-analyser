import { and, eq, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import {
  aggregates,
  answers,
  checks,
  classifications,
  goldenSet,
  items,
  runs,
} from "@/db/schema";
import { themeStats } from "@/analysis/aggregate";
import { loadClassified } from "@/analysis/load";
import { DEFAULT_POPULATION, inPopulation } from "@/analysis/types";
import { classificationsDataset, itemsDataset } from "@/export/datasets";
import { GOLDEN_SIZE, isRevealed } from "@/evidence/golden";
import { GOLDEN_SEED } from "@/evidence/service";
import { containsPii } from "@/lib/pii";
import { guardMutation } from "@/lib/mode";
import { loadThemes } from "@/lib/themes";
import {
  classificationSchema,
  clampQuoteFields,
  quoteIsVerbatim,
} from "@/schemas/classification";
import { fail, pass, type CheckResult } from "./types";

type AnswerJson = {
  answer?: string;
  extra?: string[];
  limitations?: string[];
  quotes?: { quote: string; source?: string }[];
  stats?: { label: string }[];
};

/** Every piece of free text an answer shows viewers (numbers excluded). */
export function answerText(json: unknown): string {
  const a = (json ?? {}) as AnswerJson;
  return [
    a.answer ?? "",
    ...(a.extra ?? []),
    ...(a.limitations ?? []),
    ...(a.quotes ?? []).map((q) => q.quote),
    ...(a.stats ?? []).map((s) => s.label),
  ].join("\n");
}

export type CheckConfig = {
  minN: number;
  minCitations: number;
  maxDuplicateRate: number;
};

export const DEFAULT_CHECK_CONFIG: CheckConfig = {
  minN: 15,
  minCitations: 3,
  maxDuplicateRate: 0.05,
};

type RunSpec = {
  id: string;
  promptVersion: string;
  themesVersion: string;
  model: string;
};

const sameRun = (r: RunSpec) =>
  and(
    eq(classifications.promptVersion, r.promptVersion),
    eq(classifications.themesVersion, r.themesVersion),
    eq(classifications.model, r.model),
  );

export async function runAllChecks(
  db: Db,
  run: RunSpec,
  config: CheckConfig,
): Promise<CheckResult[]> {
  const results: CheckResult[] = [];
  const rows = await db
    .select({
      itemId: classifications.itemId,
      raw: classifications.rawJson,
      quote: classifications.evidenceQuote,
      text: items.text,
      isDemo: items.isDemo,
      voice: items.voice,
    })
    .from(classifications)
    .innerJoin(items, eq(items.id, classifications.itemId))
    .where(sameRun(run));

  // 1. Schema validity (stored raw JSON re-validated; clamped quotes are stored already clamped).
  const invalid = rows.filter((r) => {
    const raw = { ...(r.raw as Record<string, unknown>) };
    delete raw.n;
    delete raw.original_evidence_quote;
    delete raw.quote_snapped_by_code;
    return !classificationSchema.safeParse(
      clampQuoteFields({ ...raw, evidence_quote: r.quote }),
    ).success;
  });
  results.push(
    invalid.length === 0
      ? pass(
          "schema_valid",
          "Every stored classification validates against the schema",
          true,
          { checked: rows.length },
        )
      : fail(
          "schema_valid",
          "Every stored classification validates against the schema",
          true,
          {
            invalid: invalid.length,
            examples: invalid.slice(0, 3).map((r) => r.itemId),
          },
        ),
  );

  // 2. Quotes are exact substrings (classification quotes and answer quotes).
  const badQuotes = rows.filter((r) => !quoteIsVerbatim(r.quote, r.text));
  const answerRows = await db
    .select()
    .from(answers)
    .where(eq(answers.runId, run.id));
  const itemText = new Map(rows.map((r) => [r.itemId, r.text]));
  let answerQuotes = 0;
  const badAnswerQuotes: string[] = [];
  for (const a of answerRows) {
    for (const q of (
      a.answerJson as { quotes?: { itemId: string; quote: string }[] }
    ).quotes ?? []) {
      answerQuotes += 1;
      const text = itemText.get(q.itemId);
      if (!text || !quoteIsVerbatim(q.quote, text))
        badAnswerQuotes.push(q.itemId);
    }
  }
  results.push(
    badQuotes.length + badAnswerQuotes.length === 0
      ? pass(
          "quotes_verbatim",
          "Every evidence quote is an exact substring of its item",
          true,
          { classificationQuotes: rows.length, answerQuotes },
        )
      : fail(
          "quotes_verbatim",
          "Every evidence quote is an exact substring of its item",
          true,
          {
            badClassificationQuotes: badQuotes.length,
            badAnswerQuotes: badAnswerQuotes.length,
          },
        ),
  );

  // 3. Top-N figures recompute from the database.
  const themes = loadThemes();
  const codes = themes.themes.map((t) => t.code);
  const data = await loadClassified(db, {
    promptVersion: run.promptVersion,
    themesVersion: run.themesVersion,
    model: run.model,
  });
  const population = data.filter((i) => inPopulation(i, DEFAULT_POPULATION));
  const recomputed = themeStats(population, codes, config.minN);
  const [snapshot] = await db
    .select()
    .from(aggregates)
    .where(
      and(
        eq(aggregates.runId, run.id),
        eq(aggregates.viewKey, "theme_stats:default"),
      ),
    );
  if (!snapshot) {
    results.push(
      fail(
        "numbers_recompute",
        "Published numbers recompute from the database",
        true,
        { reason: "No aggregate snapshot. Run pipeline:aggregate." },
      ),
    );
  } else {
    const stored = snapshot.payload as {
      theme: string;
      k: number;
      n: number;
    }[];
    const top = [...recomputed].sort((a, b) => b.k - a.k).slice(0, 5);
    const mismatches = top.filter((t) => {
      const s = stored.find((x) => x.theme === t.theme);
      return !s || s.k !== t.k || s.n !== t.n;
    });
    results.push(
      mismatches.length === 0
        ? pass(
            "numbers_recompute",
            "Published numbers recompute from the database",
            true,
            { checkedTopThemes: top.map((t) => t.theme), n: population.length },
          )
        : fail(
            "numbers_recompute",
            "Published numbers recompute from the database",
            true,
            {
              stale: mismatches.map((m) => m.theme),
              hint: "Re-run pipeline:aggregate",
            },
          ),
    );
  }

  // 4. No PII patterns in stored text or answers.
  const itemsWithPii = rows.filter((r) => containsPii(r.text));
  // Scan the answers' text, not their numbers: confidence-range decimals look like phone numbers.
  const answersWithPii = answerRows.filter((a) =>
    containsPii(answerText(a.answerJson)),
  );
  results.push(
    itemsWithPii.length + answersWithPii.length === 0
      ? pass("no_pii", "No PII patterns in stored text or answers", true, {
          checkedItems: rows.length,
        })
      : fail("no_pii", "No PII patterns in stored text or answers", true, {
          items: itemsWithPii.length,
          answers: answersWithPii.length,
        }),
  );

  // 5. No demo rows in the run.
  const demoClassified = rows.filter((r) => r.isDemo).length;
  results.push(
    demoClassified === 0
      ? pass("no_demo", "No demo rows in the run", true)
      : fail("no_demo", "No demo rows in the run", true, {
          demoRows: demoClassified,
        }),
  );

  // 6. Duplicate rate among stored customer items (first 80 characters, case-insensitive).
  const dup = await db.execute(sql`
    select count(*)::int as total, count(distinct left(lower(text), 80))::int as uniq
    from items where not is_demo and voice = 'customer'`);
  const total = Number(dup.rows[0]?.total ?? 0);
  const rate = total === 0 ? 0 : 1 - Number(dup.rows[0]?.uniq ?? 0) / total;
  results.push(
    rate <= config.maxDuplicateRate
      ? pass("duplicate_rate", "Duplicate rate below the threshold", false, {
          rate: Number(rate.toFixed(4)),
          threshold: config.maxDuplicateRate,
        })
      : fail("duplicate_rate", "Duplicate rate below the threshold", false, {
          rate: Number(rate.toFixed(4)),
          threshold: config.maxDuplicateRate,
        }),
  );

  // 7. Each answer cites enough item ids that exist; thin cuts are suppressed.
  const problems: string[] = [];
  for (const a of answerRows) {
    const json = a.answerJson as {
      quotes?: { itemId: string }[];
      stats?: { n: number; share: number | null }[];
    };
    const quotes = json.quotes ?? [];
    if (quotes.length < config.minCitations)
      problems.push(`Q${a.questionNo}: only ${quotes.length} citations`);
    if (quotes.some((q) => !itemText.has(q.itemId)))
      problems.push(`Q${a.questionNo}: cites an unknown item`);
    if ((json.stats ?? []).some((s) => s.n < config.minN && s.share !== null))
      problems.push(`Q${a.questionNo}: thin cut not suppressed`);
  }
  results.push(
    answerRows.length === 8 && problems.length === 0
      ? pass(
          "answers_cited",
          "Every answer cites enough items and thin cuts are suppressed",
          true,
          { answers: 8 },
        )
      : fail(
          "answers_cited",
          "Every answer cites enough items and thin cuts are suppressed",
          true,
          { answers: answerRows.length, problems },
        ),
  );

  // 8. Golden set complete and agreement computed.
  const gold = await db
    .select()
    .from(goldenSet)
    .where(eq(goldenSet.seed, GOLDEN_SEED));
  const labelled = gold.filter((g) => g.submittedAt !== null).length;
  const revealed = await isRevealed(db, run);
  results.push(
    labelled === GOLDEN_SIZE && revealed
      ? pass("golden_set", "Golden set labelled and agreement computed", true, {
          labelled,
        })
      : fail("golden_set", "Golden set labelled and agreement computed", true, {
          labelled,
          required: GOLDEN_SIZE,
          revealed,
        }),
  );

  // 9. Viewer-mode write guard.
  const previous = process.env.APP_MODE;
  process.env.APP_MODE = "viewer";
  const blocked = guardMutation(
    new Request("http://check.local/api/admin/import", { method: "POST" }),
  );
  if (previous === undefined) delete process.env.APP_MODE;
  else process.env.APP_MODE = previous;
  results.push(
    blocked?.status === 403
      ? pass("viewer_guard", "Viewer-mode write guard returns 403", true)
      : fail("viewer_guard", "Viewer-mode write guard returns 403", true, {
          status: blocked?.status ?? null,
        }),
  );

  // 10. Company voice never reaches customer statistics.
  const companyClassified = rows.filter((r) => r.voice === "company").length;
  const companyInPop = population.filter((p) => p.voice === "company").length;
  results.push(
    companyClassified + companyInPop === 0
      ? pass(
          "company_voice_excluded",
          "Company-voice items are excluded from customer prevalence",
          true,
        )
      : fail(
          "company_voice_excluded",
          "Company-voice items are excluded from customer prevalence",
          true,
          { classified: companyClassified, inPopulation: companyInPop },
        ),
  );

  // 11. No non-India items in published results (answers, analysis population, downloads, golden set).
  const outRows = await db
    .select({ id: items.id })
    .from(items)
    .where(eq(items.inScopeIndia, false));
  const outOfScope = new Set(outRows.map((r) => r.id));
  const inAnswers = answerRows
    .flatMap((a) =>
      ((a.answerJson as { quotes?: { itemId: string }[] }).quotes ?? []).map(
        (q) => q.itemId,
      ),
    )
    .filter((id) => outOfScope.has(id));
  const inAnalysis = data.filter((d) => outOfScope.has(d.itemId));
  const published = { ...run, status: "draft" as const };
  const inItemsDownload = (await itemsDataset(db, published)).filter((r) =>
    outOfScope.has(String(r.item_id)),
  );
  const inClassDownload = (await classificationsDataset(db, published)).filter(
    (r) => outOfScope.has(String(r.item_id)),
  );
  const inGolden = gold.filter((g) => outOfScope.has(g.itemId));
  const leaks = {
    answers: inAnswers.length,
    analysisPopulation: inAnalysis.length,
    itemsDownload: inItemsDownload.length,
    classificationsDownload: inClassDownload.length,
    goldenSet: inGolden.length,
  };
  const leaked = Object.values(leaks).reduce((a, b) => a + b, 0);
  results.push(
    leaked === 0
      ? pass("no_non_india", "No non-India items in published results", true, {
          excludedItemsInDatabase: outOfScope.size,
        })
      : fail(
          "no_non_india",
          "No non-India items in published results",
          true,
          leaks,
        ),
  );

  return results;
}

export async function storeChecks(
  db: Db,
  runId: string,
  results: CheckResult[],
): Promise<void> {
  await db.delete(checks).where(eq(checks.runId, runId));
  for (const r of results) {
    await db.insert(checks).values({
      runId,
      checkKey: r.key,
      blocking: r.blocking,
      status: r.status,
      details: { label: r.label, ...r.details },
    });
  }
}

export function blockingFailures(results: CheckResult[]): CheckResult[] {
  return results.filter((r) => r.blocking && r.status !== "pass");
}

/** Approve and Publish: all blocking checks must pass. Answers are published with the run. */
export async function approveRun(
  db: Db,
  run: RunSpec,
  config: CheckConfig,
): Promise<{ approved: boolean; results: CheckResult[] }> {
  const results = await runAllChecks(db, run, config);
  await storeChecks(db, run.id, results);
  if (blockingFailures(results).length > 0) return { approved: false, results };
  await db
    .update(answers)
    .set({ status: "approved" })
    .where(eq(answers.runId, run.id));
  await db
    .update(runs)
    .set({ status: "approved", approvedAt: new Date() })
    .where(eq(runs.id, run.id));
  return { approved: true, results };
}
