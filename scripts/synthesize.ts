import { eq } from "drizzle-orm";
import { createDb } from "@/db/client";
import { runs } from "@/db/schema";
import { loadClassified } from "@/analysis/load";
import {
  createLlmProvider,
  Limiter,
  limiterConfigFromEnv,
  requireModel,
} from "@/lib/llm";
import { LlmRunner } from "@/lib/llm/runner";
import { loadThemes } from "@/lib/themes";
import { PROMPT_VERSION } from "@/pipeline/classify";
import { synthesizeAll } from "@/pipeline/synthesize";
import { requireEnv } from "./db-client";

async function main() {
  const db = createDb(requireEnv("DATABASE_URL_ADMIN"));
  const themes = loadThemes();
  const [run] = await db
    .select()
    .from(runs)
    .where(eq(runs.status, "draft"))
    .limit(1);
  if (!run)
    throw new Error(
      "No draft run. Run pipeline:classify and pipeline:aggregate first.",
    );
  const model = requireModel("LLM_MODEL_SYNTH");
  const data = await loadClassified(db, {
    promptVersion: PROMPT_VERSION,
    themesVersion: themes.version,
    model: requireModel("LLM_MODEL_CLASSIFY"),
  });
  const runner = new LlmRunner(
    createLlmProvider(),
    new Limiter(limiterConfigFromEnv()),
    db,
    "synth",
  );
  await synthesizeAll(db, runner, {
    runId: run.id,
    model,
    themes,
    data,
    minN: Number.parseInt(process.env.MIN_N_FOR_CUTS ?? "15", 10),
  });
  await db
    .update(runs)
    .set({
      models: { ...(run.models as Record<string, string>), synth: model },
    })
    .where(eq(runs.id, run.id));
  console.log(
    `Synthesised 8 draft answers for run ${run.id} from ${data.length} classified items.`,
  );
}
main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
