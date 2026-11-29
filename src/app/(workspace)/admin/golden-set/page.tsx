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
import { loadRevealItems, type RevealItem } from "@/evidence/notes";
import { GOLDEN_SEED } from "@/evidence/service";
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
  let revealItems: RevealItem[] = [];
  if (run && revealed) {
    const cmp = await compareGolden(db, GOLDEN_SEED, run);
    summary = cmp.summary;
    revealItems = await loadRevealItems(db, GOLDEN_SEED, run);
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
        revealItems={revealItems}
      />
      <EvidenceTools
        categories={[...CATEGORIES]}
        signals={[...REPEAT_SIGNALS]}
        tokenRequired={Boolean(process.env.ADMIN_TOKEN)}
      />
    </>
  );
}
