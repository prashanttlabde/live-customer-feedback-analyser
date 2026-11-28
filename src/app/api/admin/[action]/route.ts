import { getDb } from "@/db/client";
import { guardMutation } from "@/lib/mode";
import { findSourceByName, ingestItems } from "@/pipeline/ingest";
import {
  parseCsvImport,
  parseDocument,
  parsePasteImport,
} from "@/pipeline/parse-import";
import { rescrubStoredItems } from "@/pipeline/rescrub";

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

async function handleImport(request: Request): Promise<Response> {
  const form = await request.formData();
  const sourceName = String(form.get("source") ?? "");
  const kind = String(form.get("kind") ?? "");
  const file = form.get("file");
  const pasted = String(form.get("text") ?? "");

  let content = pasted;
  if (file instanceof File && file.size > 0) {
    if (file.size > MAX_UPLOAD_BYTES) {
      return Response.json(
        { error: "File is larger than 5 MB" },
        { status: 413 },
      );
    }
    content = await file.text();
  }
  if (content.trim().length === 0) {
    return Response.json(
      { error: "Provide a file or pasted text" },
      { status: 400 },
    );
  }

  const db = getDb();
  const source = await findSourceByName(db, sourceName);
  if (!source)
    return Response.json(
      { error: `Unknown source "${sourceName}"` },
      { status: 400 },
    );

  try {
    const parsed =
      kind === "csv"
        ? parseCsvImport(content)
        : kind === "doc"
          ? parseDocument(
              content,
              form.get("split") === "turn" ? "turn" : "paragraph",
            )
          : parsePasteImport(content);
    const summary = await ingestItems(db, {
      sourceId: source.id,
      voice: kind === "doc" ? "company" : "customer",
      method: kind === "csv" ? "csv" : kind === "doc" ? "doc" : "paste",
      fileName: file instanceof File ? file.name : undefined,
      raw: parsed.items,
      skippedRows: parsed.skippedRows,
    });
    return Response.json(summary);
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Import failed" },
      { status: 400 },
    );
  }
}

/** Admin mutation entry point. Actions are implemented stage by stage. */
export async function POST(
  request: Request,
  context: { params: Promise<{ action: string }> },
): Promise<Response> {
  const blocked = guardMutation(request);
  if (blocked) return blocked;
  const { action } = await context.params;

  if (action === "import") return handleImport(request);
  if (action === "clean")
    return Response.json(await rescrubStoredItems(getDb()));
  return Response.json(
    { error: "Action not implemented yet" },
    { status: 501 },
  );
}
