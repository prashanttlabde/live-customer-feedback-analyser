import { toCsv } from "@/lib/csv-write";
import { getAnalysisData } from "@/lib/analysis-data";
import { crossTab, repeatGroup, stepSummary } from "@/journey/analysis";
import { loadJourney } from "@/journey/load";
import { PHASE_LABEL } from "@/journey/steps";
import { ratingBand } from "@/analysis/types";

type Row = Record<string, unknown>;

const DICTIONARY = `# Journey data dictionary

Files are stamped in stamp.json with the journey run id, date, prompt version and model. Demo data and personal information are never included.
Quotes are verbatim and at most 20 words; full third-party text is not included.

- tags: one row per tagged customer item: primary_step (S01-S14 or unassigned), secondary_steps (up to 2, separated by |), experience (pain, neutral, delight, mixed), user_stage_hint, sentiment (-2 to 2), confidence (1-5), evidence_quote.
- step_summary: n per step over assigned items, share with 95% Wilson interval, experience split, mean sentiment and metric phase. "insufficient data" means fewer items than the minimum sample size.
- step_source, step_band, step_theme, step_repeat: Step x group counts. Themes and repeat signal come from the main classification (read-only). Groups below the minimum sample size are blank.
- Counts show what people write about, not where customers drop off. Public posts over-represent bad experiences, and silent non-returners are invisible.
`;

function tables(
  tagged: Awaited<ReturnType<typeof loadJourney>>["tagged"],
  minN: number,
) {
  const flat = (t: ReturnType<typeof crossTab>): Row[] =>
    t.rows.map((r) => ({
      step: r.step,
      label: r.label,
      ...Object.fromEntries(
        t.columns.map((c, i) => [
          `${c.key} (n=${c.total})`,
          r.cells[i] ?? "insufficient data",
        ]),
      ),
    }));
  return {
    step_summary: stepSummary(tagged, minN, "all").steps.map((s) => ({
      step: s.step,
      label: s.label,
      metric_phase: PHASE_LABEL[s.metricPhase],
      n: s.n,
      share: s.share?.share ?? null,
      ci95_low: s.share?.low ?? null,
      ci95_high: s.share?.high ?? null,
      pain: s.experience.pain,
      neutral: s.experience.neutral,
      delight: s.experience.delight,
      mixed: s.experience.mixed,
      mean_sentiment: s.meanSentiment,
      note: s.suppressed ? "insufficient data" : "",
    })),
    step_source: flat(crossTab(tagged, "all", (t) => [t.source], minN)),
    step_band: flat(
      crossTab(tagged, "all", (t) => [ratingBand(t.rating)], minN),
    ),
    step_theme: flat(crossTab(tagged, "all", (t) => t.themes, minN)),
    step_repeat: flat(crossTab(tagged, "all", repeatGroup, minN)),
  } satisfies Record<string, Row[]>;
}

/** Public, read-only journey downloads for the latest approved journey run. */
export async function GET(
  _request: Request,
  context: { params: Promise<{ file: string }> },
): Promise<Response> {
  const { file } = await context.params;
  const match = file.match(/^([a-z_]+)\.(csv|json|md)$/);
  if (!match) return Response.json({ error: "Unknown file" }, { status: 404 });
  const [, name, ext] = match;
  const { run, tagged } = await loadJourney();
  if (!run)
    return Response.json(
      { error: "No approved journey run has been published yet" },
      { status: 404 },
    );
  if (name === "dictionary" && ext === "md")
    return new Response(DICTIONARY, {
      headers: { "content-type": "text/markdown; charset=utf-8" },
    });
  if (name === "stamp" && ext === "json") {
    return Response.json({
      journeyRunId: run.id,
      status: run.status,
      generatedAt: new Date().toISOString(),
      promptVersion: run.promptVersion,
      model: run.model,
    });
  }
  const { minN } = await getAnalysisData();
  const all: Record<string, Row[]> = {
    tags: tagged.map((t) => ({
      item_id: t.itemId,
      source: t.source,
      rating: t.rating,
      primary_step: t.primaryStep,
      secondary_steps: t.secondarySteps.join("|"),
      experience: t.experience,
      user_stage_hint: t.userStageHint,
      sentiment: t.sentiment,
      confidence: t.confidence,
      evidence_quote: t.evidenceQuote.split(/\s+/).slice(0, 20).join(" "),
    })),
    ...tables(tagged, minN),
  };
  const rows = all[name];
  if (!rows || ext === "md")
    return Response.json({ error: "Unknown file" }, { status: 404 });
  const headers = (type: string) => ({
    "content-type": `${type}; charset=utf-8`,
    "content-disposition": `attachment; filename="journey_${file}"`,
  });
  return ext === "csv"
    ? new Response(toCsv(rows), { headers: headers("text/csv") })
    : new Response(JSON.stringify(rows, null, 1), {
        headers: headers("application/json"),
      });
}
