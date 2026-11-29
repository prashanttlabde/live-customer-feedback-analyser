import { EvidenceTools } from "@/components/EvidenceTools";
import { GoldenSetClient } from "@/components/GoldenSetClient";
import { PageHeader } from "@/components/PageHeader";
import { getDb } from "@/db/client";
import { requireAdminMode } from "@/lib/admin-page";
import {
  compareGolden,
  GOLDEN_SIZE,
  isRevealed,
  listGoldenRows,
} from "@/evidence/golden";
import { GOLDEN_SEED } from "@/evidence/service";
import { goldenSet } from "@/db/schema";
import { eq } from "drizzle-orm";
import { loadThemes } from "@/lib/themes";
import { getVisibleRun } from "@/lib/visible-run";
import { CATEGORIES, REPEAT_SIGNALS } from "@/schemas/classification";

export default async function GoldenSetPage() {
  await requireAdminMode();
  const db = getDb();
  const run = await getVisibleRun(db, "admin");
  const themes = loadThemes().themes.map((t) => ({
    code: t.code,
    label: t.label,
  }));
  const rows = run ? await listGoldenRows(db, GOLDEN_SEED) : [];
  const allDone = rows.length === GOLDEN_SIZE && rows.every((r) => r.submitted);
  const revealed = run && allDone ? await isRevealed(db, run) : false;

  let summary: Record<string, number | null> | null = null;
  let diffs: {
    itemId: string;
    field: string;
    admin: string;
    ai: string;
    note: string | null;
  }[] = [];
  if (run && revealed) {
    const cmp = await compareGolden(db, GOLDEN_SEED, run);
    summary = cmp.summary;
    const gold = await db
      .select()
      .from(goldenSet)
      .where(eq(goldenSet.seed, GOLDEN_SEED));
    const notes = new Map(
      gold.map((g) => [
        g.itemId,
        (g.adminLabels as { failureNote?: string } | null)?.failureNote ?? null,
      ]),
    );
    diffs = cmp.disagreements.map((d) => ({
      ...d,
      note: notes.get(d.itemId) ?? null,
    }));
  }
  const stage =
    !run || rows.length === 0
      ? "empty"
      : revealed
        ? "revealed"
        : allDone
          ? "ready"
          : "labelling";
  return (
    <>
      <PageHeader
        title="Golden set"
        subtitle="Hand-label 20 items blind, then reveal the engine's answers and compare."
      />
      <GoldenSetClient
        stage={stage}
        rows={rows.map((r) => ({
          itemId: r.itemId,
          text: r.text,
          source: r.source,
          submitted: r.submitted,
        }))}
        themes={themes}
        categories={[...CATEGORIES]}
        signals={[...REPEAT_SIGNALS]}
        tokenRequired={Boolean(process.env.ADMIN_TOKEN)}
        summary={summary}
        diffs={diffs}
      />
      <EvidenceTools
        categories={[...CATEGORIES]}
        signals={[...REPEAT_SIGNALS]}
        tokenRequired={Boolean(process.env.ADMIN_TOKEN)}
      />
    </>
  );
}
