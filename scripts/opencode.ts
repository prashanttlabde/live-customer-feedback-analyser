import { readFileSync, writeFileSync } from "node:fs";
import { createDb } from "@/db/client";
import {
  createLlmProvider,
  limiterConfigFromEnv,
  requireModel,
  Limiter,
} from "@/lib/llm";
import { LlmRunner } from "@/lib/llm/runner";
import {
  codeFrequencies,
  runOpenCoding,
  samplePilotItems,
} from "@/pipeline/opencode";
import { requireEnv } from "./db-client";

const SEED = 20261130;
const SAMPLE = 100;

async function main() {
  const db = createDb(requireEnv("DATABASE_URL_ADMIN"));
  const model = requireModel("LLM_MODEL_CLASSIFY");
  const runner = new LlmRunner(
    createLlmProvider(),
    new Limiter(limiterConfigFromEnv()),
    db,
    "opencode",
  );
  const sample = await samplePilotItems(db, SAMPLE, SEED);
  console.log(`Sampled ${sample.length} items (seed ${SEED}).`);
  const results = await runOpenCoding(
    runner,
    model,
    readFileSync("prompts/opencode.v1.md", "utf8"),
    sample,
    20,
  );
  writeFileSync(
    "docs/pilot/opencode-results.json",
    JSON.stringify(results, null, 1),
  );
  const freq = codeFrequencies(results);
  const lines = [
    "# Open-coding pilot (no fixed themes)",
    "",
    `Model: ${model}. Seed: ${SEED}. Items coded: ${results.length} of ${sample.length}.`,
    "",
    "| Code | Items |",
    "|---|---|",
    ...freq.map(([code, n]) => `| ${code} | ${n} |`),
  ];
  writeFileSync("docs/pilot/opencode-summary.md", lines.join("\n") + "\n");
  console.log(`Coded ${results.length} items, ${freq.length} distinct codes.`);
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? `${e.name}: ${e.message}` : e);
  process.exit(1);
});
