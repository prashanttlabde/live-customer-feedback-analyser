import { and, eq, sql } from "drizzle-orm";
import { cache } from "react";
import { getDb } from "@/db/client";
import { withDbRetry } from "@/db/retry";
import { aggregates, checks } from "@/db/schema";
import { getAppMode } from "./config";
import { getVisibleRun, type VisibleRun } from "./visible-run";

export type RunSummary = {
  run: VisibleRun | null;
  collected: number;
  analysed: number;
  sources: string[];
  dateRange: { from: string | null; to: string | null };
  healthy: boolean;
  pendingClassification: boolean;
};

const EMPTY: RunSummary = {
  run: null,
  collected: 0,
  analysed: 0,
  sources: [],
  dateRange: { from: null, to: null },
  healthy: true,
  pendingClassification: false,
};

/** One cached read per request, shared by the sidebar, header chips and Overview. */
export const getRunSummary = cache(async (): Promise<RunSummary> => {
  try {
    return await withDbRetry(
      async () => {
        const db = getDb();
        const run = await getVisibleRun(db, getAppMode());
        const collected = await db.execute(
          sql`select count(*)::int n from items where not is_demo and in_scope_india and voice = 'customer'`,
        );
        if (!run)
          return { ...EMPTY, collected: Number(collected.rows[0]?.n ?? 0) };

        const analysed = await db.execute(sql`
        select count(*)::int n,
               min(i.posted_at) as from_date, max(i.posted_at) as to_date,
               array_agg(distinct s.name) as sources
        from classifications c
        join items i on i.id = c.item_id
        join sources s on s.id = i.source_id
        where c.prompt_version = ${run.promptVersion} and c.themes_version = ${run.themesVersion}
          and c.model = ${run.model} and not i.is_demo and i.in_scope_india and i.voice = 'customer'`);
        const failing = await db
          .select({ n: sql<number>`count(*)::int` })
          .from(checks)
          .where(
            and(
              eq(checks.runId, run.id),
              eq(checks.blocking, true),
              sql`${checks.status} <> 'pass'`,
            ),
          );
        const row = analysed.rows[0];
        const iso = (v: unknown) =>
          v ? new Date(String(v)).toISOString().slice(0, 10) : null;
        return {
          run,
          collected: Number(collected.rows[0]?.n ?? 0),
          analysed: Number(row?.n ?? 0),
          sources: ((row?.sources as string[] | null) ?? []).sort(),
          dateRange: { from: iso(row?.from_date), to: iso(row?.to_date) },
          healthy: (failing[0]?.n ?? 0) === 0 || run.status !== "approved",
          pendingClassification: run.status !== "approved",
        };
      },
      2,
      800,
    );
  } catch {
    return { ...EMPTY, healthy: false };
  }
});

export type OpportunityRow = {
  theme: string;
  label: string;
  prevalence: number;
  score: number;
  bands: { band: string; share: number | null; n: number }[];
};

type Ranked = {
  theme: string;
  label: string;
  prevalence: number;
  score: number;
};
type CutGroup = {
  group: string;
  n: number;
  suppressed: boolean;
  themes: { theme: string; interval: { share: number } | null }[];
};

/** Top opportunities from the stored ranking snapshot, with each theme's share per rating band. */
export const getTopOpportunities = cache(
  async (limit = 3): Promise<OpportunityRow[]> => {
    const { run } = await getRunSummary();
    if (!run) return [];
    try {
      const db = getDb();
      const rows = await withDbRetry(() =>
        db
          .select()
          .from(aggregates)
          .where(
            and(
              eq(aggregates.runId, run.id),
              sql`${aggregates.viewKey} in ('ranking:default', 'cut:ratingBand:default')`,
            ),
          ),
      );
      const ranking = rows.find((r) => r.viewKey === "ranking:default")
        ?.payload as { ranked: Ranked[] } | undefined;
      const bands =
        (rows.find((r) => r.viewKey === "cut:ratingBand:default")?.payload as
          CutGroup[] | undefined) ?? [];
      return (ranking?.ranked ?? []).slice(0, limit).map((r) => ({
        theme: r.theme,
        label: r.label,
        prevalence: r.prevalence,
        score: r.score,
        bands: bands
          .filter((b) => b.group !== "no rating")
          .map((b) => ({
            band: b.group,
            n: b.n,
            share: b.suppressed
              ? null
              : (b.themes.find((t) => t.theme === r.theme)?.interval?.share ??
                null),
          })),
      }));
    } catch {
      return [];
    }
  },
);

export type PipelineStep = {
  name: string;
  state: "done" | "ready" | "in_progress" | "failed";
  detail: string;
};

/** Step chips for the Run pipeline card, derived from what exists in the database. */
export const getPipelineSteps = cache(async (): Promise<PipelineStep[]> => {
  const summary = await getRunSummary();
  const { run } = summary;
  try {
    const db = getDb();
    const aggs = run
      ? await db.execute(
          sql`select count(*)::int n from aggregates where run_id = ${run.id}`,
        )
      : { rows: [{ n: 0 }] };
    const ans = run
      ? await db.execute(
          sql`select count(*)::int n from answers where run_id = ${run.id}`,
        )
      : { rows: [{ n: 0 }] };
    const chk = run
      ? await db.execute(
          sql`select count(*) filter (where status <> 'pass' and blocking)::int bad, count(*)::int n from checks where run_id = ${run.id}`,
        )
      : { rows: [{ bad: 0, n: 0 }] };
    const aggN = Number(aggs.rows[0]?.n ?? 0);
    const ansN = Number(ans.rows[0]?.n ?? 0);
    const chkN = Number(chk.rows[0]?.n ?? 0);
    const chkBad = Number(chk.rows[0]?.bad ?? 0);
    const classifyState: PipelineStep["state"] =
      summary.analysed === 0
        ? "ready"
        : summary.analysed < summary.collected
          ? "in_progress"
          : "done";
    return [
      {
        name: "Collect",
        state: summary.collected > 0 ? "done" : "ready",
        detail: `${summary.collected} items`,
      },
      {
        name: "Clean",
        state: summary.collected > 0 ? "done" : "ready",
        detail: "scrubbed and de-duplicated on import",
      },
      {
        name: "Classify (AI)",
        state: classifyState,
        detail: `${summary.analysed} analysed`,
      },
      {
        name: "Discover themes (AI)",
        state: aggN > 0 ? "done" : "ready",
        detail: aggN > 0 ? "candidates computed" : "not run",
      },
      {
        name: "Aggregate and score",
        state: aggN > 0 ? "done" : "ready",
        detail: `${aggN} views`,
      },
      {
        name: "Synthesise (AI)",
        state: ansN === 8 ? "done" : "ready",
        detail: `${ansN} of 8 answers`,
      },
      {
        name: "Run checks",
        state: chkN === 0 ? "ready" : chkBad > 0 ? "failed" : "done",
        detail:
          chkN === 0
            ? "not run"
            : chkBad > 0
              ? `${chkBad} blocking failing`
              : "all blocking pass",
      },
    ];
  } catch {
    return [];
  }
});
