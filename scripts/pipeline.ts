import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { fetchAppleReviews } from "@/connectors/apple";
import { fetchPlayReviews } from "@/connectors/play";
import { fetchYoutubeComments } from "@/connectors/youtube";
import { createDb } from "@/db/client";
import {
  addSource,
  findSourceByName,
  ingestItems,
  listSources,
} from "@/pipeline/ingest";
import {
  parseCsvImport,
  parseDocument,
  parsePasteImport,
} from "@/pipeline/parse-import";
import { rescrubStoredItems } from "@/pipeline/rescrub";
import { collectionStats } from "@/pipeline/stats";
import { requireEnv } from "./db-client";

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    source: { type: "string" },
    type: { type: "string" },
    name: { type: "string" },
    url: { type: "string" },
    method: { type: "string" },
    note: { type: "string" },
    app: { type: "string" },
    video: { type: "string" },
    limit: { type: "string" },
    file: { type: "string" },
    split: { type: "string" },
    country: { type: "string" },
    market: { type: "string" },
  },
});

function need(value: string | undefined, flag: string): string {
  if (!value) throw new Error(`Missing --${flag}`);
  return value;
}

async function main(): Promise<void> {
  const db = createDb(requireEnv("DATABASE_URL_ADMIN"));
  const [command, sub] = positionals;

  if (command === "source" && sub === "add") {
    const row = await addSource(db, {
      type: need(values.type, "type"),
      name: need(values.name, "name"),
      urlOrId: values.url,
      accessMethod: need(values.method, "method"),
      accessNote: need(values.note, "note"),
    });
    console.log(`Added source "${row.name}" (${row.id})`);
  } else if (command === "source" && sub === "list") {
    for (const s of await listSources(db)) {
      console.log(
        `${s.name} | ${s.type} | ${s.accessMethod} | raw-download=${s.allowRawTextDownload}`,
      );
    }
  } else if (command === "collect") {
    const source = await findSourceByName(db, need(values.source, "source"));
    if (!source)
      throw new Error(`Unknown source "${values.source}". Add it first.`);
    const limit = Number.parseInt(values.limit ?? "500", 10);
    const raw =
      sub === "apple"
        ? await fetchAppleReviews(
            need(values.app, "app"),
            values.country ?? "in",
          )
        : sub === "play"
          ? await fetchPlayReviews(need(values.app, "app"), limit)
          : sub === "youtube"
            ? await fetchYoutubeComments(
                need(values.video, "video"),
                requireEnv("YOUTUBE_API_KEY"),
                limit,
              )
            : (() => {
                throw new Error("collect needs one of: apple | play | youtube");
              })();
    console.log(
      JSON.stringify(
        await ingestItems(db, {
          sourceId: source.id,
          voice: "customer",
          method: "api",
          // Apple and Play are fetched for the India storefront; YouTube has no market, so the text decides.
          market:
            sub === "apple"
              ? (values.country ?? "in").toUpperCase()
              : sub === "play"
                ? "IN"
                : values.market,
          raw,
        }),
      ),
    );
  } else if (command === "import") {
    const source = await findSourceByName(db, need(values.source, "source"));
    if (!source)
      throw new Error(`Unknown source "${values.source}". Add it first.`);
    const content = readFileSync(need(values.file, "file"), "utf8");
    const parsed =
      sub === "csv"
        ? parseCsvImport(content)
        : sub === "paste"
          ? parsePasteImport(content)
          : sub === "doc"
            ? parseDocument(
                content,
                values.split === "turn" ? "turn" : "paragraph",
              )
            : (() => {
                throw new Error("import needs one of: csv | paste | doc");
              })();
    const summary = await ingestItems(db, {
      sourceId: source.id,
      voice: sub === "doc" ? "company" : "customer",
      method: sub === "csv" ? "csv" : sub === "paste" ? "paste" : "doc",
      fileName: values.file,
      // Manual imports take the batch market from --market, else from the source label.
      market: values.market ?? source.name,
      raw: parsed.items,
      skippedRows: parsed.skippedRows,
    });
    console.log(JSON.stringify(summary));
  } else if (command === "clean") {
    console.log(JSON.stringify(await rescrubStoredItems(db)));
  } else if (command === "stats") {
    console.log(JSON.stringify(await collectionStats(db), null, 2));
  } else {
    throw new Error(
      "Commands: source add|list, collect apple|play|youtube, import csv|paste|doc, clean, stats",
    );
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
