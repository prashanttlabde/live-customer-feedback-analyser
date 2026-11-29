import {
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { items } from "./schema";

/**
 * Journey module tables. Isolated: nothing in the main schema references them, and this module only
 * reads `items` and `classifications` while writing to these two tables.
 */
export const journeyStatusEnum = pgEnum("journey_status", [
  "draft",
  "approved",
]);

export const journeyRuns = pgTable("journey_runs", {
  id: uuid("id").primaryKey().defaultRandom(),
  status: journeyStatusEnum("status").notNull().default("draft"),
  promptVersion: text("prompt_version").notNull(),
  model: text("model").notNull(),
  scope: jsonb("scope").notNull().default({}),
  pausedUntil: timestamp("paused_until", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  approvedAt: timestamp("approved_at", { withTimezone: true }),
});

export const journeyTags = pgTable(
  "journey_tags",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    journeyRunId: uuid("journey_run_id")
      .notNull()
      .references(() => journeyRuns.id),
    itemId: uuid("item_id")
      .notNull()
      .references(() => items.id),
    primaryStep: text("primary_step").notNull(),
    secondarySteps: text("secondary_steps").array().notNull(),
    experience: text("experience").notNull(),
    userStageHint: text("user_stage_hint").notNull(),
    sentiment: smallint("sentiment").notNull(),
    evidenceQuote: text("evidence_quote").notNull(),
    evidenceQuoteEn: text("evidence_quote_en"),
    confidence: integer("confidence").notNull(),
    reasoning: text("reasoning").notNull(),
    taggedAt: timestamp("tagged_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("journey_tags_run_item_uq").on(t.journeyRunId, t.itemId),
    index("journey_tags_step_idx").on(t.primaryStep),
  ],
);
