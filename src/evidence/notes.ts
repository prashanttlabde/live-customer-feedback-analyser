import { and, eq, inArray } from "drizzle-orm";
import type { Db } from "@/db/client";
import {
  classifications,
  corrections,
  goldenNotes,
  items,
  sources,
} from "@/db/schema";
import type { LlmRunner } from "@/lib/llm/runner";
import { type FieldKey, type GoldenLabels } from "./agreement";
import { addCorrection } from "./corrections";
import { compareGolden, type RunSpec } from "./golden";
import {
  draftFailureNote,
  DRAFT_PROMPT_VERSION,
  pickCorrectionCandidates,
  type Candidate,
} from "./draft";

export type NoteRecord = {
  failureType: string;
  note: string;
  aiDraft: string | null;
  draftedBy: string;
  status: string;
};

export type RevealItem = {
  itemId: string;
  source: string;
  text: string;
  /** Every field that differs for this item (category, repeat_signal, top_theme, themes_overlap). */
  fields: FieldKey[];
  human: GoldenLabels;
  engine: GoldenLabels & { reasoning: string; evidenceQuote: string };
  note: NoteRecord | null;
  suggested: Candidate | null;
  confirmed: boolean;
};

const mismatchFields = (c: {
  category: boolean;
  repeat_signal: boolean;
  top_theme: boolean;
  themes_overlap: number;
}): FieldKey[] => [
  ...(c.category ? [] : (["category"] as const)),
  ...(c.repeat_signal ? [] : (["repeat_signal"] as const)),
  ...(c.top_theme ? [] : (["top_theme"] as const)),
  ...(c.themes_overlap < 1 ? (["themes_overlap"] as const) : []),
];

/** Everything the reveal screen and the Evidence export need, grouped by item. Mismatched items only. */
export async function loadRevealItems(
  db: Db,
  seed: number,
  run: RunSpec,
): Promise<RevealItem[]> {
  const cmp = await compareGolden(db, seed, run);
  const ids = cmp.comparisons.map((c) => c.itemId);
  if (ids.length === 0) return [];
  const meta = await db
    .select({ id: items.id, text: items.text, source: sources.name })
    .from(items)
    .innerJoin(sources, eq(sources.id, items.sourceId))
    .where(inArray(items.id, ids));
  const engine = await db
    .select({
      itemId: classifications.itemId,
      reasoning: classifications.reasoning,
      quote: classifications.evidenceQuote,
    })
    .from(classifications)
    .where(
      and(
        inArray(classifications.itemId, ids),
        eq(classifications.promptVersion, run.promptVersion),
        eq(classifications.themesVersion, run.themesVersion),
        eq(classifications.model, run.model),
      ),
    );
  const notes = await db
    .select()
    .from(goldenNotes)
    .where(eq(goldenNotes.seed, seed));
  const confirmedIds = new Set(
    (await db.select({ itemId: corrections.itemId }).from(corrections)).map(
      (c) => c.itemId,
    ),
  );
  const metaById = new Map(meta.map((m) => [m.id, m]));
  const engineById = new Map(engine.map((e) => [e.itemId, e]));
  const noteById = new Map(notes.map((n) => [n.itemId, n]));

  const all = cmp.comparisons
    .map((c) => ({ c, fields: mismatchFields(c) }))
    .filter((x) => x.fields.length > 0)
    .map(({ c, fields }): RevealItem => {
      const m = metaById.get(c.itemId);
      const e = engineById.get(c.itemId);
      const n = noteById.get(c.itemId);
      return {
        itemId: c.itemId,
        source: m?.source ?? "",
        text: m?.text ?? "",
        fields,
        human: c.admin,
        engine: {
          ...c.ai,
          reasoning: e?.reasoning ?? "",
          evidenceQuote: e?.quote ?? "",
        },
        note: n
          ? {
              failureType: n.failureType,
              note: n.note,
              aiDraft: n.aiDraft,
              draftedBy: n.draftedBy,
              status: n.status,
            }
          : null,
        suggested: null,
        confirmed: confirmedIds.has(c.itemId),
      };
    });
  const picks = new Map(
    pickCorrectionCandidates(
      // The suggestion set is fixed: confirming one never makes a replacement appear.
      all.map((i) => ({
        itemId: i.itemId,
        fields: i.fields,
        note: i.note
          ? {
              failureType: i.note.failureType,
              note: i.note.note,
              status: i.note.status,
            }
          : null,
      })),
    ).map((p) => [p.itemId, p]),
  );
  return all.map((i) => ({ ...i, suggested: picks.get(i.itemId) ?? null }));
}

/** Drafts notes for up to `limit` mismatched items that have none yet. Returns how many remain. */
export async function draftPending(
  db: Db,
  runner: LlmRunner,
  seed: number,
  run: RunSpec,
  model: string,
  limit: number,
): Promise<{ drafted: number; remaining: number }> {
  const all = await loadRevealItems(db, seed, run);
  const todo = all.filter((i) => i.note === null);
  let drafted = 0;
  for (const item of todo.slice(0, limit)) {
    const { draft } = await draftFailureNote(runner, model, {
      reviewText: item.text,
      human: item.human,
      engine: item.engine,
      mismatchedFields: item.fields,
    });
    await db
      .insert(goldenNotes)
      .values({
        seed,
        itemId: item.itemId,
        failureType: draft.failure_type,
        note: draft.note,
        aiDraft: draft.note,
        draftedBy: "ai",
        status: "pending",
        model,
        promptVersion: DRAFT_PROMPT_VERSION,
      })
      .onConflictDoNothing();
    drafted += 1;
  }
  return { drafted, remaining: todo.length - drafted };
}

/** The admin clicks Accept: unchanged AI text is "accepted", changed text is "edited". Never done silently. */
export async function acceptNote(
  db: Db,
  seed: number,
  itemId: string,
  text: string,
): Promise<void> {
  const [row] = await db
    .select()
    .from(goldenNotes)
    .where(and(eq(goldenNotes.seed, seed), eq(goldenNotes.itemId, itemId)));
  const note = text.trim();
  if (!row) {
    await db.insert(goldenNotes).values({
      seed,
      itemId,
      failureType: "unclear",
      note,
      aiDraft: null,
      draftedBy: "admin",
      status: "edited",
    });
    return;
  }
  await db
    .update(goldenNotes)
    .set({
      note,
      status:
        row.aiDraft !== null && note === row.aiDraft ? "accepted" : "edited",
      updatedAt: new Date(),
    })
    .where(eq(goldenNotes.id, row.id));
}

export async function acceptAll(
  db: Db,
  seed: number,
  notes: { itemId: string; note: string }[],
): Promise<number> {
  for (const n of notes) await acceptNote(db, seed, n.itemId, n.note);
  return notes.length;
}

/** Moves a suggested correction into the corrections log once the admin confirms it. */
export async function confirmCorrection(
  db: Db,
  seed: number,
  run: RunSpec,
  itemId: string,
): Promise<void> {
  const reveal = await loadRevealItems(db, seed, run);
  const item = reveal.find((i) => i.itemId === itemId);
  if (!item) throw new Error("That item has no mismatch to correct");
  if (item.confirmed) throw new Error("Already in the corrections log");
  if (!item.note)
    throw new Error("Write or draft a note first: it becomes the reason");
  const corrected: Record<string, unknown> = {};
  if (item.fields.includes("category"))
    corrected.category = item.human.category;
  if (item.fields.includes("repeat_signal"))
    corrected.repeat_signal = item.human.repeat_signal;
  if (
    item.fields.includes("top_theme") ||
    item.fields.includes("themes_overlap")
  )
    corrected.themes = item.human.themes;
  await addCorrection(db, {
    itemId,
    correctedOutput: corrected,
    reason: item.note.note,
  });
}
