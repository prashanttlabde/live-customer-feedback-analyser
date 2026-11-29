import { eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { items } from "@/db/schema";
import { journeyTags } from "@/db/journey-schema";
import { fail, pass, type CheckResult } from "@/checks/types";
import { containsPii } from "@/lib/pii";
import { quoteIsVerbatim } from "@/schemas/classification";
import { journeyTagSchema } from "./schema";
import { STEP_CODES, UNASSIGNED } from "./steps";

/** Non-blocking checks for the Journey module. They never gate the main run's approval. */
export async function runJourneyChecks(
  db: Db,
  journeyRunId: string,
): Promise<CheckResult[]> {
  const rows = await db
    .select({ tag: journeyTags, text: items.text, isDemo: items.isDemo })
    .from(journeyTags)
    .innerJoin(items, eq(items.id, journeyTags.itemId))
    .where(eq(journeyTags.journeyRunId, journeyRunId));
  const out: CheckResult[] = [];

  const invalid = rows.filter(
    ({ tag }) =>
      !journeyTagSchema.safeParse({
        primary_step: tag.primaryStep,
        secondary_steps: tag.secondarySteps,
        experience: tag.experience,
        user_stage_hint: tag.userStageHint,
        sentiment: tag.sentiment,
        evidence_quote: tag.evidenceQuote,
        evidence_quote_en: tag.evidenceQuoteEn,
        confidence: tag.confidence,
        reasoning: tag.reasoning,
      }).success,
  );
  out.push(
    invalid.length === 0
      ? pass(
          "journey_schema",
          "Every journey tag validates against the schema",
          false,
          { checked: rows.length },
        )
      : fail(
          "journey_schema",
          "Every journey tag validates against the schema",
          false,
          { invalid: invalid.length },
        ),
  );

  const badQuotes = rows.filter(
    ({ tag, text }) => !quoteIsVerbatim(tag.evidenceQuote, text),
  );
  out.push(
    badQuotes.length === 0
      ? pass(
          "journey_quotes",
          "Every journey quote is an exact substring of its item",
          false,
          { checked: rows.length },
        )
      : fail(
          "journey_quotes",
          "Every journey quote is an exact substring of its item",
          false,
          { bad: badQuotes.length },
        ),
  );

  const counts = new Map<string, number>();
  for (const { tag } of rows)
    counts.set(tag.primaryStep, (counts.get(tag.primaryStep) ?? 0) + 1);
  const assigned = STEP_CODES.reduce((s, c) => s + (counts.get(c) ?? 0), 0);
  const unassigned = counts.get(UNASSIGNED) ?? 0;
  out.push(
    assigned + unassigned === rows.length
      ? pass("journey_counts", "Step counts recompute from the tags", false, {
          assigned,
          unassigned,
          total: rows.length,
        })
      : fail("journey_counts", "Step counts recompute from the tags", false, {
          assigned,
          unassigned,
          total: rows.length,
        }),
  );

  const pii = rows.filter(
    ({ tag, text }) => containsPii(tag.evidenceQuote) || containsPii(text),
  );
  out.push(
    pii.length === 0
      ? pass("journey_pii", "No PII patterns in journey quotes or items", false)
      : fail(
          "journey_pii",
          "No PII patterns in journey quotes or items",
          false,
          { rows: pii.length },
        ),
  );

  const demo = rows.filter((r) => r.isDemo).length;
  out.push(
    demo === 0
      ? pass("journey_demo", "No demo rows in the journey run", false)
      : fail("journey_demo", "No demo rows in the journey run", false, {
          demo,
        }),
  );

  const rate = rows.length === 0 ? 0 : unassigned / rows.length;
  out.push(
    pass("journey_unassigned", "Unassigned rate (reported)", false, {
      unassigned,
      total: rows.length,
      rate: Number(rate.toFixed(3)),
    }),
  );
  return out;
}
