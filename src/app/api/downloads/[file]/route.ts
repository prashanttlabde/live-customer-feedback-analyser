import { getDb } from "@/db/client";
import { getAppMode } from "@/lib/config";
import { toCsv } from "@/lib/csv-write";
import { getVisibleRun } from "@/lib/visible-run";
import {
  answersDataset,
  classificationsDataset,
  DATA_DICTIONARY,
  evidenceDataset,
  itemsDataset,
  rankingDataset,
  themesDataset,
  type Row,
} from "@/export/datasets";

const TABLES: Record<
  string,
  (
    db: ReturnType<typeof getDb>,
    run: NonNullable<Awaited<ReturnType<typeof getVisibleRun>>>,
  ) => Promise<Row[]>
> = {
  items: itemsDataset,
  classifications: classificationsDataset,
  themes: themesDataset,
  ranking: rankingDataset,
  answers: answersDataset,
};

const notFound = (message: string) =>
  Response.json({ error: message }, { status: 404 });

/** Public, read-only downloads for the latest approved run. */
export async function GET(
  _request: Request,
  context: { params: Promise<{ file: string }> },
): Promise<Response> {
  const { file } = await context.params;
  const match = file.match(/^([a-z_]+)\.(csv|json|md)$/);
  if (!match) return notFound("Unknown file");
  const [, name, ext] = match;
  const db = getDb();
  const run = await getVisibleRun(db, getAppMode());
  if (!run) return notFound("No approved run has been published yet");

  if (name === "dictionary" && ext === "md") {
    return new Response(DATA_DICTIONARY, {
      headers: { "content-type": "text/markdown; charset=utf-8" },
    });
  }
  if (name === "stamp" && ext === "json") {
    return Response.json({
      runId: run.id,
      status: run.status,
      generatedAt: new Date().toISOString(),
      promptVersion: run.promptVersion,
      themesVersion: run.themesVersion,
      model: run.model,
    });
  }
  const headers = (type: string) => ({
    "content-type": `${type}; charset=utf-8`,
    "content-disposition": `attachment; filename="${file}"`,
  });
  if (name === "evidence" && ext === "json") {
    return new Response(JSON.stringify(await evidenceDataset(db), null, 1), {
      headers: headers("application/json"),
    });
  }
  const build = TABLES[name];
  if (!build || ext === "md") return notFound("Unknown file");
  const rows = await build(db, run);
  return ext === "csv"
    ? new Response(toCsv(rows), { headers: headers("text/csv") })
    : new Response(JSON.stringify(rows, null, 1), {
        headers: headers("application/json"),
      });
}
