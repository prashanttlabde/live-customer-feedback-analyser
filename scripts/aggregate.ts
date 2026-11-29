import { eq } from "drizzle-orm";
import { createDb } from "@/db/client";
import { runs } from "@/db/schema";
import { loadClassified } from "@/analysis/load";
import { loadThemes } from "@/lib/themes";
import { requireModel } from "@/lib/llm";
import {
  buildViews,
  ensureOpportunityConfig,
  writeAggregates,
} from "@/pipeline/aggregate";
import { PROMPT_VERSION } from "@/pipeline/classify";
import { requireEnv } from "./db-client";

async function main() {
  const db = createDb(requireEnv("DATABASE_URL_ADMIN"));
  const themes = loadThemes();
  const minN = Number.parseInt(process.env.MIN_N_FOR_CUTS ?? "15", 10);
  const [run] = await db
    .select()
    .from(runs)
    .where(eq(runs.status, "draft"))
    .limit(1);
  if (!run) throw new Error("No draft run. Run pipeline:classify first.");
  const data = await loadClassified(db, {
    promptVersion: PROMPT_VERSION,
    themesVersion: themes.version,
    model: requireModel("LLM_MODEL_CLASSIFY"),
  });
  const configs = await ensureOpportunityConfig(db, themes);
  const views = buildViews(data, themes, configs, minN);
  const written = await writeAggregates(db, run.id, views);
  await db
    .update(runs)
    .set({
      configSnapshot: { minN, population: "default", classified: data.length },
    })
    .where(eq(runs.id, run.id));
  console.log(
    JSON.stringify({
      runId: run.id,
      classified: data.length,
      views: written,
      minN,
    }),
  );
}
main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
