import { sql, type SQL } from "drizzle-orm";
import {
  bigserial,
  boolean,
  customType,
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

const tsvector = customType<{ data: string }>({
  dataType() {
    return "tsvector";
  },
});

const createdAt = () =>
  timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

export const voiceEnum = pgEnum("voice", ["customer", "company"]);
export const runStatusEnum = pgEnum("run_status", [
  "draft",
  "paused",
  "approved",
]);
export const answerStatusEnum = pgEnum("answer_status", ["draft", "approved"]);
export const themeStatusEnum = pgEnum("theme_status", [
  "active",
  "candidate",
  "rejected",
]);

export const sources = pgTable("sources", {
  id: uuid("id").primaryKey().defaultRandom(),
  type: text("type").notNull(),
  name: text("name").notNull(),
  urlOrId: text("url_or_id"),
  accessMethod: text("access_method").notNull(),
  accessNote: text("access_note").notNull(),
  status: text("status").notNull().default("planned"),
  allowRawTextDownload: boolean("allow_raw_text_download")
    .notNull()
    .default(false),
  isDemo: boolean("is_demo").notNull().default(false),
  createdAt: createdAt(),
});

export const importBatches = pgTable("import_batches", {
  id: uuid("id").primaryKey().defaultRandom(),
  sourceId: uuid("source_id")
    .notNull()
    .references(() => sources.id),
  method: text("method").notNull(),
  fileName: text("file_name"),
  rowCount: integer("row_count").notNull().default(0),
  keptCount: integer("kept_count").notNull().default(0),
  notes: text("notes"),
  /** Market stated for this batch (admin-set for manual imports). */
  market: text("market"),
  isDemo: boolean("is_demo").notNull().default(false),
  createdAt: createdAt(),
});

export const items = pgTable(
  "items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sourceId: uuid("source_id")
      .notNull()
      .references(() => sources.id),
    batchId: uuid("batch_id").references(() => importBatches.id),
    externalId: text("external_id"),
    publicUrl: text("public_url"),
    text: text("text").notNull(),
    rating: smallint("rating"),
    postedAt: timestamp("posted_at", { withTimezone: true }),
    voice: voiceEnum("voice").notNull(),
    collectedAt: timestamp("collected_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    dedupeHash: text("dedupe_hash").notNull(),
    language: text("language"),
    isDemo: boolean("is_demo").notNull().default(false),
    /** IN, AE, SA, AU, SG, US, GB, other or unknown. */
    market: text("market"),
    /** `source` when stated by the source or batch, `heuristic` when detected from the text. */
    marketMethod: text("market_method"),
    /** True only when the market is IN, or unknown with no non-India signal in the text. */
    inScopeIndia: boolean("in_scope_india").notNull().default(true),
    tsv: tsvector("tsv").generatedAlwaysAs(
      (): SQL => sql`to_tsvector('simple', "text")`,
    ),
  },
  (t) => [
    uniqueIndex("items_dedupe_hash_uq").on(t.dedupeHash),
    index("items_source_idx").on(t.sourceId),
    index("items_voice_demo_idx").on(t.voice, t.isDemo),
    index("items_posted_at_idx").on(t.postedAt),
    index("items_in_scope_idx").on(t.inScopeIndia),
    index("items_tsv_idx").using("gin", t.tsv),
  ],
);

export const themes = pgTable(
  "themes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    version: text("version").notNull(),
    code: text("code").notNull(),
    label: text("label").notNull(),
    description: text("description"),
    status: themeStatusEnum("status").notNull().default("active"),
    isOutOfBounds: boolean("is_out_of_bounds").notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("themes_version_code_uq").on(t.version, t.code)],
);

export const runs = pgTable("runs", {
  id: uuid("id").primaryKey().defaultRandom(),
  status: runStatusEnum("status").notNull().default("draft"),
  configSnapshot: jsonb("config_snapshot").notNull().default({}),
  seed: integer("seed"),
  promptVersions: jsonb("prompt_versions").notNull().default({}),
  models: jsonb("models").notNull().default({}),
  themesVersion: text("themes_version"),
  pausedUntil: timestamp("paused_until", { withTimezone: true }),
  createdAt: createdAt(),
  approvedAt: timestamp("approved_at", { withTimezone: true }),
});

export const classifications = pgTable(
  "classifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    itemId: uuid("item_id")
      .notNull()
      .references(() => items.id),
    runId: uuid("run_id").references(() => runs.id),
    promptVersion: text("prompt_version").notNull(),
    themesVersion: text("themes_version").notNull(),
    model: text("model").notNull(),
    rawJson: jsonb("raw_json").notNull(),
    category: text("category").notNull(),
    journeyStage: text("journey_stage").notNull(),
    repeatSignal: text("repeat_signal").notNull(),
    themes: text("themes").array().notNull(),
    postServiceExpectation: text("post_service_expectation"),
    needTrigger: text("need_trigger"),
    alternativesUsed: text("alternatives_used").array().notNull(),
    reasonInOwnWords: text("reason_in_own_words"),
    unmetNeed: text("unmet_need"),
    rebookingWasRedoOrRefund: boolean("rebooking_was_redo_or_refund"),
    nothingWentWrongButNoRebook: boolean(
      "nothing_went_wrong_but_no_rebook",
    ).notNull(),
    isDemandSidePost: boolean("is_demand_side_post").notNull(),
    city: text("city"),
    householdType: text("household_type").notNull(),
    discoveryChannel: text("discovery_channel").notNull(),
    sentiment: smallint("sentiment").notNull(),
    evidenceQuote: text("evidence_quote").notNull(),
    evidenceQuoteEn: text("evidence_quote_en"),
    reasoning: text("reasoning").notNull(),
    confidence: smallint("confidence").notNull(),
    classifiedAt: timestamp("classified_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("classifications_item_version_model_uq").on(
      t.itemId,
      t.promptVersion,
      t.themesVersion,
      t.model,
    ),
    index("classifications_category_idx").on(t.category),
    index("classifications_repeat_signal_idx").on(t.repeatSignal),
    index("classifications_city_idx").on(t.city),
    index("classifications_household_idx").on(t.householdType),
    index("classifications_discovery_idx").on(t.discoveryChannel),
    index("classifications_themes_idx").using("gin", t.themes),
  ],
);

export const classificationFailures = pgTable(
  "classification_failures",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    itemId: uuid("item_id")
      .notNull()
      .references(() => items.id),
    promptVersion: text("prompt_version").notNull(),
    error: text("error").notNull(),
    attempts: integer("attempts").notNull().default(1),
    lastAttemptAt: timestamp("last_attempt_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("classification_failures_item_prompt_uq").on(
      t.itemId,
      t.promptVersion,
    ),
  ],
);

export const opportunityConfig = pgTable("opportunity_config", {
  id: uuid("id").primaryKey().defaultRandom(),
  themeCode: text("theme_code").notNull().unique(),
  controllability: smallint("controllability"),
  linkToMetric: smallint("link_to_metric"),
  rationale: text("rationale"),
  confirmedByAdmin: boolean("confirmed_by_admin").notNull().default(false),
  aiProposed: jsonb("ai_proposed"),
  updatedAt: createdAt(),
});

export const aggregates = pgTable(
  "aggregates",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    runId: uuid("run_id")
      .notNull()
      .references(() => runs.id),
    viewKey: text("view_key").notNull(),
    filters: jsonb("filters").notNull().default({}),
    payload: jsonb("payload").notNull(),
    n: integer("n").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("aggregates_run_view_idx").on(t.runId, t.viewKey)],
);

export const answers = pgTable(
  "answers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    runId: uuid("run_id")
      .notNull()
      .references(() => runs.id),
    questionNo: smallint("question_no").notNull(),
    answerJson: jsonb("answer_json").notNull(),
    status: answerStatusEnum("status").notNull().default("draft"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("answers_run_question_uq").on(t.runId, t.questionNo)],
);

export const goldenSet = pgTable(
  "golden_set",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    seed: integer("seed").notNull(),
    itemId: uuid("item_id")
      .notNull()
      .references(() => items.id),
    adminLabels: jsonb("admin_labels"),
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("golden_set_seed_item_uq").on(t.seed, t.itemId)],
);

export const goldenResults = pgTable("golden_results", {
  id: uuid("id").primaryKey().defaultRandom(),
  model: text("model").notNull(),
  promptVersion: text("prompt_version").notNull(),
  field: text("field").notNull(),
  agreement: text("agreement").notNull(),
  itemDiffs: jsonb("item_diffs").notNull().default([]),
  failureNotes: text("failure_notes"),
  createdAt: createdAt(),
});

/** One failure note per golden-set item: AI-drafted, then accepted or edited by the admin. */
export const goldenNotes = pgTable(
  "golden_notes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    seed: integer("seed").notNull(),
    itemId: uuid("item_id")
      .notNull()
      .references(() => items.id),
    failureType: text("failure_type").notNull(),
    /** The note as it currently stands (draft or the admin's edit). */
    note: text("note").notNull(),
    /** The original AI draft, kept so an edit can be told apart from an unchanged acceptance. */
    aiDraft: text("ai_draft"),
    draftedBy: text("drafted_by").notNull(),
    status: text("status").notNull().default("pending"),
    model: text("model"),
    promptVersion: text("prompt_version"),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [uniqueIndex("golden_notes_seed_item_uq").on(t.seed, t.itemId)],
);

export const corrections = pgTable("corrections", {
  id: uuid("id").primaryKey().defaultRandom(),
  itemId: uuid("item_id")
    .notNull()
    .references(() => items.id),
  aiOutput: jsonb("ai_output").notNull(),
  correctedOutput: jsonb("corrected_output").notNull(),
  reason: text("reason").notNull(),
  correctedAt: timestamp("corrected_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const checks = pgTable("checks", {
  id: uuid("id").primaryKey().defaultRandom(),
  runId: uuid("run_id")
    .notNull()
    .references(() => runs.id),
  checkKey: text("check_key").notNull(),
  blocking: boolean("blocking").notNull(),
  status: text("status").notNull(),
  details: jsonb("details").notNull().default({}),
  ranAt: timestamp("ran_at", { withTimezone: true }).notNull().defaultNow(),
});

export const referenceFacts = pgTable("reference_facts", {
  id: uuid("id").primaryKey().defaultRandom(),
  key: text("key").notNull().unique(),
  value: text("value").notNull(),
  citation: text("citation").notNull(),
  url: text("url"),
  createdAt: createdAt(),
});

export const apiUsage = pgTable(
  "api_usage",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    ts: timestamp("ts", { withTimezone: true }).notNull().defaultNow(),
    purpose: text("purpose").notNull(),
    model: text("model").notNull(),
    requests: integer("requests").notNull().default(1),
    promptTokens: integer("prompt_tokens").notNull().default(0),
    completionTokens: integer("completion_tokens").notNull().default(0),
    status: text("status").notNull(),
  },
  (t) => [index("api_usage_ts_idx").on(t.ts)],
);

/** The only table the production viewer role may write to. */
export const rateLimits = pgTable("rate_limits", {
  key: text("key").primaryKey(),
  count: integer("count").notNull().default(0),
  tokens: integer("tokens").notNull().default(0),
  windowStart: timestamp("window_start", { withTimezone: true })
    .notNull()
    .defaultNow(),
});
