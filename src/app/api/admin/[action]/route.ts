import { getDb } from "@/db/client";
import { z } from "zod";
import {
  approveRun,
  DEFAULT_CHECK_CONFIG,
  runAllChecks,
  storeChecks,
} from "@/checks/run-checks";
import { guardMutation } from "@/lib/mode";
import { loadThemes } from "@/lib/themes";
import { getVisibleRun } from "@/lib/visible-run";
import { validLabels } from "@/evidence/agreement";
import {
  generateGoldenSet,
  revealAndCompare,
  saveGoldenLabels,
} from "@/evidence/golden";
import { addCorrection, removeCorrection } from "@/evidence/corrections";
import {
  acceptAll,
  acceptNote,
  confirmCorrection,
  draftPending,
} from "@/evidence/notes";
import { evidenceExport, GOLDEN_SEED } from "@/evidence/service";
import {
  createLlmProvider,
  Limiter,
  limiterConfigFromEnv,
  requireModel,
} from "@/lib/llm";
import { LlmRunner } from "@/lib/llm/runner";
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
      // Admin-set market for this batch; falls back to the source label.
      market: String(form.get("market") ?? "").trim() || source.name,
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

const labelsSchema = z.object({
  itemId: z.string().uuid(),
  category: z.string(),
  repeat_signal: z.string(),
  themes: z.array(z.string()),
});
/** Notes may use a separate model so they do not draw on the classification model's daily quota. */
const draftModel = () =>
  process.env.LLM_MODEL_DRAFT?.trim() || requireModel("LLM_MODEL_SYNTH");
const draftSchema = z.object({
  limit: z.number().int().min(1).max(5).default(3),
});
const acceptAllSchema = z.object({
  notes: z
    .array(
      z.object({
        itemId: z.string().uuid(),
        note: z.string().trim().min(3).max(1000),
      }),
    )
    .max(20),
});
const noteSchema = z.object({
  itemId: z.string().uuid(),
  note: z.string().trim().min(3).max(1000),
});
const correctionSchema = z.object({
  itemId: z.string().uuid(),
  correctedOutput: z.object({
    category: z.string().optional(),
    repeat_signal: z.string().optional(),
    themes: z.array(z.string()).optional(),
  }),
  reason: z.string().trim().min(5).max(1000),
});

async function handleEvidence(
  action: string,
  request: Request,
): Promise<Response> {
  const db = getDb();
  const run = await getVisibleRun(db, "admin");
  if (!run)
    return Response.json(
      { error: "No classification run exists yet" },
      { status: 409 },
    );
  const body: unknown = await request.json().catch(() => ({}));
  const codes = new Set(loadThemes().themes.map((t) => t.code));

  if (action === "golden-generate") {
    return Response.json({
      items: await generateGoldenSet(db, run, GOLDEN_SEED),
    });
  }
  if (action === "golden-label") {
    const p = labelsSchema.safeParse(body);
    if (!p.success)
      return Response.json({ error: "Invalid labels" }, { status: 400 });
    const problem = validLabels(p.data, codes);
    if (problem) return Response.json({ error: problem }, { status: 400 });
    await saveGoldenLabels(db, GOLDEN_SEED, p.data.itemId, {
      category: p.data.category,
      repeat_signal: p.data.repeat_signal,
      themes: p.data.themes,
    });
    return Response.json({ ok: true });
  }
  if (action === "golden-reveal") {
    try {
      const result = await revealAndCompare(db, GOLDEN_SEED, run);
      return Response.json({
        summary: result.summary,
        disagreements: result.disagreements.length,
      });
    } catch (error) {
      return Response.json(
        { error: error instanceof Error ? error.message : "Reveal failed" },
        { status: 409 },
      );
    }
  }
  if (action === "golden-draft") {
    // Drafts a few notes per call so the screen can show progress; the client repeats until none remain.
    const p = draftSchema.safeParse(body);
    const limit = p.success ? p.data.limit : 3;
    try {
      const runner = new LlmRunner(
        createLlmProvider(),
        new Limiter(limiterConfigFromEnv()),
        db,
        "golden_draft",
      );
      return Response.json(
        await draftPending(db, runner, GOLDEN_SEED, run, draftModel(), limit),
      );
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Drafting failed";
      return Response.json({ error: message }, { status: 502 });
    }
  }
  if (action === "golden-note-accept") {
    const p = noteSchema.safeParse(body);
    if (!p.success)
      return Response.json(
        { error: "A note of 3 to 1000 characters is required" },
        { status: 400 },
      );
    await acceptNote(db, GOLDEN_SEED, p.data.itemId, p.data.note);
    return Response.json({ ok: true });
  }
  if (action === "golden-accept-all") {
    const p = acceptAllSchema.safeParse(body);
    if (!p.success)
      return Response.json({ error: "Invalid notes" }, { status: 400 });
    return Response.json({
      accepted: await acceptAll(db, GOLDEN_SEED, p.data.notes),
    });
  }
  if (action === "correction-remove") {
    const p = z.object({ itemId: z.string().uuid() }).safeParse(body);
    if (!p.success)
      return Response.json({ error: "Invalid item" }, { status: 400 });
    return Response.json({
      removed: await removeCorrection(db, p.data.itemId),
    });
  }
  if (action === "correction-confirm") {
    const p = z.object({ itemId: z.string().uuid() }).safeParse(body);
    if (!p.success)
      return Response.json({ error: "Invalid item" }, { status: 400 });
    try {
      await confirmCorrection(db, GOLDEN_SEED, run, p.data.itemId);
      return Response.json({ ok: true });
    } catch (error) {
      return Response.json(
        { error: error instanceof Error ? error.message : "Failed" },
        { status: 400 },
      );
    }
  }
  if (action === "correction-add") {
    const p = correctionSchema.safeParse(body);
    if (!p.success)
      return Response.json({ error: "Invalid correction" }, { status: 400 });
    try {
      await addCorrection(db, p.data);
      return Response.json({ ok: true });
    } catch (error) {
      return Response.json(
        { error: error instanceof Error ? error.message : "Failed" },
        { status: 400 },
      );
    }
  }
  return new Response(await evidenceExport(db), {
    headers: { "content-type": "text/markdown; charset=utf-8" },
  });
}

/** Admin mutation entry point. Actions are implemented stage by stage. */
export async function POST(
  request: Request,
  context: { params: Promise<{ action: string }> },
): Promise<Response> {
  const blocked = guardMutation(request);
  if (blocked) return blocked;
  const { action } = await context.params;

  if (action === "checks-run" || action === "approve") {
    const db = getDb();
    const run = await getVisibleRun(db, "admin");
    if (!run)
      return Response.json({ error: "No run to check" }, { status: 409 });
    const config = {
      ...DEFAULT_CHECK_CONFIG,
      minN: Number.parseInt(process.env.MIN_N_FOR_CUTS ?? "15", 10),
    };
    if (action === "approve")
      return Response.json(await approveRun(db, run, config));
    const results = await runAllChecks(db, run, config);
    await storeChecks(db, run.id, results);
    return Response.json({ approved: false, results });
  }
  if (action === "import") return handleImport(request);
  if (
    [
      "golden-generate",
      "golden-label",
      "golden-reveal",
      "golden-draft",
      "golden-note-accept",
      "golden-accept-all",
      "correction-confirm",
      "correction-remove",
      "correction-add",
      "evidence-export",
    ].includes(action)
  ) {
    return handleEvidence(action, request);
  }
  if (action === "clean")
    return Response.json(await rescrubStoredItems(getDb()));
  return Response.json(
    { error: "Action not implemented yet" },
    { status: 501 },
  );
}
