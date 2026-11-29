import { parseArgs } from "node:util";
import { eq } from "drizzle-orm";
import { createDb } from "@/db/client";
import { withDbRetry } from "@/db/retry";
import { journeyRuns } from "@/db/journey-schema";
import {
  createLlmProvider,
  Limiter,
  limiterConfigFromEnv,
  requireModel,
} from "@/lib/llm";
import { LlmRunner } from "@/lib/llm/runner";
import { getVisibleRun } from "@/lib/visible-run";
import {
  ensureJourneyRun,
  runJourneyTagging,
  selectJourneyPending,
  TOKENS_PER_ITEM,
  type JourneyScope,
} from "@/journey/tag";
import { requireEnv } from "./db-client";

const { values } = parseArgs({
  options: {
    yes: { type: "boolean", default: false },
    wait: { type: "boolean", default: false },
    approve: { type: "boolean", default: false },
    limit: { type: "string" },
    source: { type: "string" },
    band: { type: "string" },
    batch: { type: "string", default: "8" },
    seed: { type: "string", default: "20261130" },
  },
});

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const db = createDb(requireEnv("DATABASE_URL_ADMIN"));
  const main = await getVisibleRun(db, "admin");
  if (!main) throw new Error("The main classification must run first.");
  const model =
    process.env.LLM_MODEL_JOURNEY?.trim() || requireModel("LLM_MODEL_CLASSIFY");
  const scope: JourneyScope = {
    source: values.source,
    band: values.band,
    limit: values.limit ? Number.parseInt(values.limit, 10) : undefined,
  };
  const journeyRunId = await ensureJourneyRun(db, model, scope);

  if (values.approve) {
    await db
      .update(journeyRuns)
      .set({ status: "approved", approvedAt: new Date() })
      .where(eq(journeyRuns.id, journeyRunId));
    console.log(
      `Journey run ${journeyRunId} approved. The main run's approval is unaffected.`,
    );
    return;
  }
  const seed = Number.parseInt(values.seed, 10);
  let pending = await withDbRetry(() =>
    selectJourneyPending(db, main, journeyRunId, scope, seed),
  );
  const tokensPerDay = Number.parseInt(requireEnv("LLM_TOKENS_PER_DAY"), 10);
  const tokens = pending.length * TOKENS_PER_ITEM;
  console.log(
    `Journey run ${journeyRunId}. Pending items: ${pending.length}. Estimated tokens: ${tokens} (about ${Math.max(1, Math.ceil(tokens / tokensPerDay))} day(s) at ${tokensPerDay} tokens/day).`,
  );
  if (!values.yes) {
    console.log(
      "Dry run only. Re-run with --yes to start (it shares the daily quota with the main pipeline).",
    );
    return;
  }
  const runner = new LlmRunner(
    createLlmProvider(),
    new Limiter(limiterConfigFromEnv()),
    db,
    "journey",
  );
  for (;;) {
    const out = await runJourneyTagging(
      db,
      runner,
      { model, journeyRunId, batchSize: Number.parseInt(values.batch, 10) },
      pending,
      (m) => console.log(m),
    );
    console.log(JSON.stringify(out));
    if (out.status === "complete" || !values.wait) return;
    await sleep(
      Math.max(
        60_000,
        (out.resumeAt?.getTime() ?? Date.now() + 3_600_000) -
          Date.now() +
          30_000,
      ),
    );
    pending = await withDbRetry(() =>
      selectJourneyPending(db, main, journeyRunId, scope, seed),
    );
    if (pending.length === 0) return;
  }
}
main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
