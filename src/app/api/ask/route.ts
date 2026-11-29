import { z } from "zod";
import { getDb } from "@/db/client";
import { getAppMode } from "@/lib/config";
import { createLlmProvider, requireModel } from "@/lib/llm";
import { QuotaExhaustedError, TransientLlmError } from "@/lib/llm/types";
import { loadThemes } from "@/lib/themes";
import {
  checkLimits,
  clientIp,
  envInt,
  hashIp,
  pgCounterStore,
  recordTokens,
} from "@/lib/ratelimit";
import { getVisibleRun } from "@/lib/visible-run";
import { serverErrorCode } from "@/lib/server-error";
import { TimeoutError, withTimeout } from "@/lib/with-timeout";
import { answerQuestion, queryTerms, retrieveEvidence } from "@/pipeline/ask";

export const maxDuration = 60;

const bodySchema = z.object({ question: z.string().trim().min(3).max(300) });
const busy = () =>
  Response.json(
    {
      error: "busy",
      message: "The free AI quota is busy right now. Please try again later.",
    },
    { status: 503 },
  );

/** Viewer-safe POST: read-only answers from stored, approved data. Writes only rate_limits counters. */
export async function POST(request: Request): Promise<Response> {
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json(
      { error: 'Send JSON {"question": "..."} with 3 to 300 characters.' },
      { status: 400 },
    );
  }
  const db = getDb();
  const store = pgCounterStore(db);
  const decision = await checkLimits(store, {
    endpoint: "ask",
    ipHash: hashIp(clientIp(request)),
    perHour: envInt("RATE_LIMIT_ASK_PER_HOUR", 15),
    dailyTokenCap: envInt("LLM_DAILY_TOKEN_CAP", 40000),
  });
  if (!decision.allowed) {
    return decision.reason === "daily_cap"
      ? busy()
      : Response.json(
          {
            error: "rate_limited",
            message: "Too many requests this hour. Try again later.",
          },
          { status: 429 },
        );
  }
  try {
    const run = await getVisibleRun(db, getAppMode());
    if (!run) {
      return Response.json({
        answer:
          "No approved results have been published yet, so there is nothing to answer from.",
        sufficient: false,
        evidence: [],
        themes: [],
      });
    }
    const themes = loadThemes();
    const evidence = await retrieveEvidence(
      db,
      run,
      queryTerms(parsed.data.question),
    );
    const result = await withTimeout(
      answerQuestion(
        createLlmProvider(),
        requireModel("LLM_MODEL_CLASSIFY"),
        parsed.data.question,
        evidence,
        themes,
      ),
      45_000,
    );
    await recordTokens(store, result.tokens);
    return Response.json({ ...result, runId: run.id });
  } catch (error) {
    if (
      error instanceof QuotaExhaustedError ||
      error instanceof TransientLlmError
    )
      return busy();
    if (error instanceof TimeoutError) {
      return Response.json(
        { error: "timeout", message: "That took too long. Please try again." },
        { status: 504 },
      );
    }
    console.error(
      JSON.stringify({
        event: "ask_error",
        message: String(error).slice(0, 200),
      }),
    );
    return Response.json(
      {
        error: "server_error",
        message: "Something went wrong.",
        code: serverErrorCode(error),
      },
      { status: 500 },
    );
  }
}
