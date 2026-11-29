import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { createDb } from "@/db/client";
import { withDbRetry } from "@/db/retry";
import { themes as themesTable } from "@/db/schema";
import {
  createLlmProvider,
  limiterConfigFromEnv,
  Limiter,
  requireModel,
} from "@/lib/llm";
import { LlmRunner } from "@/lib/llm/runner";
import { loadThemes } from "@/lib/themes";
import {
  DEFAULT_TOKENS_PER_ITEM,
  ensureRun,
  estimateRun,
  runClassification,
  selectPending,
  type ClassifyConfig,
} from "@/pipeline/classify";
import { requireEnv } from "./db-client";

const { values } = parseArgs({
  options: {
    yes: { type: "boolean", default: false },
    wait: { type: "boolean", default: false },
    limit: { type: "string" },
    batch: { type: "string", default: "6" },
    cap: { type: "string", default: "130" },
    seed: { type: "string", default: "20261130" },
  },
});

/** Analysis plan: how many items per source to classify (rest stay collected but unanalysed). */
const CAPS: Record<string, number> = {
  "YouTube comments: Urban Company and home-service videos (IN)": 90,
  "Trustpilot: Urban Company (India reviewers)": 1000,
  "Trustpilot: Urban Company (other markets, excl. Australia)": 1000,
  "Reddit (summarised, not verbatim)": 80,
  "Trustpilot (summarised, not verbatim)": 20,
  "X (summarised, not verbatim)": 1000,
  "YouTube (summarised, not verbatim)": 1000,
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const db = createDb(requireEnv("DATABASE_URL_ADMIN"));
  const model = requireModel("LLM_MODEL_CLASSIFY");
  const themes = loadThemes();
  for (const t of themes.themes) {
    await db
      .insert(themesTable)
      .values({
        version: themes.version,
        code: t.code,
        label: t.label,
        description: t.description,
        isOutOfBounds: t.outOfBounds,
      })
      .onConflictDoNothing();
  }
  const seed = Number.parseInt(values.seed, 10);
  let pending = await selectPending(db, {
    model,
    themesVersion: themes.version,
    caps: CAPS,
    defaultCap: Number.parseInt(values.cap, 10),
    seed,
  });
  if (values.limit)
    pending = pending.slice(0, Number.parseInt(values.limit, 10));

  const tokensPerDay = Number.parseInt(requireEnv("LLM_TOKENS_PER_DAY"), 10);
  const tokensPerMinute = limiterConfigFromEnv().tokensPerMinute;
  const est = estimateRun(
    pending.length,
    Number.parseInt(values.batch, 10),
    DEFAULT_TOKENS_PER_ITEM,
    { tokensPerDay, tokensPerMinute },
  );
  console.log(
    `Model ${model}. Pending items: ${est.items}. Requests (batches, before repairs): ${est.batches}.`,
  );
  console.log(
    `Estimated tokens: ${est.tokens}. At ${tokensPerMinute} tokens/min: about ${est.minutes} min. At ${tokensPerDay} tokens/day: about ${est.days} day(s).`,
  );
  if (!values.yes) {
    console.log("Dry run only. Re-run with --yes to start.");
    return;
  }

  const runId = await ensureRun(db, {
    model,
    promptTemplate: "",
    themes,
    batchSize: 0,
  });
  const config: ClassifyConfig = {
    model,
    promptTemplate: readFileSync("prompts/classify.v1.md", "utf8"),
    themes,
    batchSize: Number.parseInt(values.batch, 10),
    runId,
  };
  const runner = new LlmRunner(
    createLlmProvider(),
    new Limiter(limiterConfigFromEnv()),
    db,
    "classify",
  );
  let remaining = pending;
  let consecutiveErrors = 0;
  for (;;) {
    try {
      remaining = await withDbRetry(() =>
        selectPending(db, {
          model,
          themesVersion: themes.version,
          caps: CAPS,
          defaultCap: Number.parseInt(values.cap, 10),
          seed,
        }),
      );
      if (remaining.length === 0) return;
      const outcome = await runClassification(
        db,
        runner,
        config,
        remaining,
        (m) => console.log(m),
      );
      consecutiveErrors = 0;
      console.log(JSON.stringify(outcome));
      if (outcome.status === "complete") return;
      if (!values.wait) {
        console.log(
          `Paused: daily quota used. Re-run after ${outcome.resumeAt?.toISOString() ?? "the quota resets"}; progress is saved.`,
        );
        return;
      }
      const ms = Math.max(
        60_000,
        (outcome.resumeAt?.getTime() ?? Date.now() + 3_600_000) -
          Date.now() +
          30_000,
      );
      console.log(
        `Waiting ${Math.round(ms / 60000)} min for the quota to reset...`,
      );
      await sleep(ms);
    } catch (error) {
      consecutiveErrors += 1;
      console.error(
        `Run error (${consecutiveErrors}/5): ${error instanceof Error ? error.message.slice(0, 200) : error}`,
      );
      if (!values.wait || consecutiveErrors >= 5) throw error;
      await sleep(60_000 * consecutiveErrors);
    }
  }
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? `${e.name}: ${e.message}` : e);
  process.exit(1);
});
