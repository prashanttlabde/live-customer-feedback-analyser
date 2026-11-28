CREATE TYPE "public"."answer_status" AS ENUM('draft', 'approved');--> statement-breakpoint
CREATE TYPE "public"."run_status" AS ENUM('draft', 'paused', 'approved');--> statement-breakpoint
CREATE TYPE "public"."theme_status" AS ENUM('active', 'candidate', 'rejected');--> statement-breakpoint
CREATE TYPE "public"."voice" AS ENUM('customer', 'company');--> statement-breakpoint
CREATE TABLE "aggregates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"run_id" uuid NOT NULL,
	"view_key" text NOT NULL,
	"filters" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"payload" jsonb NOT NULL,
	"n" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "answers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"run_id" uuid NOT NULL,
	"question_no" smallint NOT NULL,
	"answer_json" jsonb NOT NULL,
	"status" "answer_status" DEFAULT 'draft' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "api_usage" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"ts" timestamp with time zone DEFAULT now() NOT NULL,
	"purpose" text NOT NULL,
	"model" text NOT NULL,
	"requests" integer DEFAULT 1 NOT NULL,
	"prompt_tokens" integer DEFAULT 0 NOT NULL,
	"completion_tokens" integer DEFAULT 0 NOT NULL,
	"status" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "checks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"run_id" uuid NOT NULL,
	"check_key" text NOT NULL,
	"blocking" boolean NOT NULL,
	"status" text NOT NULL,
	"details" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"ran_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "classification_failures" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"item_id" uuid NOT NULL,
	"prompt_version" text NOT NULL,
	"error" text NOT NULL,
	"attempts" integer DEFAULT 1 NOT NULL,
	"last_attempt_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "classifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"item_id" uuid NOT NULL,
	"run_id" uuid,
	"prompt_version" text NOT NULL,
	"themes_version" text NOT NULL,
	"model" text NOT NULL,
	"raw_json" jsonb NOT NULL,
	"category" text NOT NULL,
	"journey_stage" text NOT NULL,
	"repeat_signal" text NOT NULL,
	"themes" text[] NOT NULL,
	"post_service_expectation" text,
	"need_trigger" text,
	"alternatives_used" text[] NOT NULL,
	"reason_in_own_words" text,
	"unmet_need" text,
	"rebooking_was_redo_or_refund" boolean,
	"nothing_went_wrong_but_no_rebook" boolean NOT NULL,
	"is_demand_side_post" boolean NOT NULL,
	"city" text,
	"household_type" text NOT NULL,
	"discovery_channel" text NOT NULL,
	"sentiment" smallint NOT NULL,
	"evidence_quote" text NOT NULL,
	"evidence_quote_en" text,
	"reasoning" text NOT NULL,
	"confidence" smallint NOT NULL,
	"classified_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "corrections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"item_id" uuid NOT NULL,
	"ai_output" jsonb NOT NULL,
	"corrected_output" jsonb NOT NULL,
	"reason" text NOT NULL,
	"corrected_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "golden_results" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"model" text NOT NULL,
	"prompt_version" text NOT NULL,
	"field" text NOT NULL,
	"agreement" text NOT NULL,
	"item_diffs" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"failure_notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "golden_set" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"seed" integer NOT NULL,
	"item_id" uuid NOT NULL,
	"admin_labels" jsonb,
	"submitted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "import_batches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"source_id" uuid NOT NULL,
	"method" text NOT NULL,
	"file_name" text,
	"row_count" integer DEFAULT 0 NOT NULL,
	"kept_count" integer DEFAULT 0 NOT NULL,
	"notes" text,
	"is_demo" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"source_id" uuid NOT NULL,
	"batch_id" uuid,
	"external_id" text,
	"public_url" text,
	"text" text NOT NULL,
	"rating" smallint,
	"posted_at" timestamp with time zone,
	"voice" "voice" NOT NULL,
	"collected_at" timestamp with time zone DEFAULT now() NOT NULL,
	"dedupe_hash" text NOT NULL,
	"language" text,
	"is_demo" boolean DEFAULT false NOT NULL,
	"tsv" "tsvector" GENERATED ALWAYS AS (to_tsvector('simple', "text")) STORED
);
--> statement-breakpoint
CREATE TABLE "opportunity_config" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"theme_code" text NOT NULL,
	"controllability" smallint,
	"link_to_metric" smallint,
	"rationale" text,
	"confirmed_by_admin" boolean DEFAULT false NOT NULL,
	"ai_proposed" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "opportunity_config_theme_code_unique" UNIQUE("theme_code")
);
--> statement-breakpoint
CREATE TABLE "rate_limits" (
	"key" text PRIMARY KEY NOT NULL,
	"count" integer DEFAULT 0 NOT NULL,
	"tokens" integer DEFAULT 0 NOT NULL,
	"window_start" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "reference_facts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"key" text NOT NULL,
	"value" text NOT NULL,
	"citation" text NOT NULL,
	"url" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "reference_facts_key_unique" UNIQUE("key")
);
--> statement-breakpoint
CREATE TABLE "runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"status" "run_status" DEFAULT 'draft' NOT NULL,
	"config_snapshot" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"seed" integer,
	"prompt_versions" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"models" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"themes_version" text,
	"paused_until" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"approved_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "sources" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"type" text NOT NULL,
	"name" text NOT NULL,
	"url_or_id" text,
	"access_method" text NOT NULL,
	"access_note" text NOT NULL,
	"status" text DEFAULT 'planned' NOT NULL,
	"allow_raw_text_download" boolean DEFAULT false NOT NULL,
	"is_demo" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "themes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"version" text NOT NULL,
	"code" text NOT NULL,
	"label" text NOT NULL,
	"description" text,
	"status" "theme_status" DEFAULT 'active' NOT NULL,
	"is_out_of_bounds" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "aggregates" ADD CONSTRAINT "aggregates_run_id_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."runs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "answers" ADD CONSTRAINT "answers_run_id_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."runs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "checks" ADD CONSTRAINT "checks_run_id_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."runs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "classification_failures" ADD CONSTRAINT "classification_failures_item_id_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "classifications" ADD CONSTRAINT "classifications_item_id_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "classifications" ADD CONSTRAINT "classifications_run_id_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."runs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "corrections" ADD CONSTRAINT "corrections_item_id_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "golden_set" ADD CONSTRAINT "golden_set_item_id_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "import_batches" ADD CONSTRAINT "import_batches_source_id_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."sources"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "items" ADD CONSTRAINT "items_source_id_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."sources"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "items" ADD CONSTRAINT "items_batch_id_import_batches_id_fk" FOREIGN KEY ("batch_id") REFERENCES "public"."import_batches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "aggregates_run_view_idx" ON "aggregates" USING btree ("run_id","view_key");--> statement-breakpoint
CREATE UNIQUE INDEX "answers_run_question_uq" ON "answers" USING btree ("run_id","question_no");--> statement-breakpoint
CREATE INDEX "api_usage_ts_idx" ON "api_usage" USING btree ("ts");--> statement-breakpoint
CREATE UNIQUE INDEX "classifications_item_version_model_uq" ON "classifications" USING btree ("item_id","prompt_version","themes_version","model");--> statement-breakpoint
CREATE INDEX "classifications_category_idx" ON "classifications" USING btree ("category");--> statement-breakpoint
CREATE INDEX "classifications_repeat_signal_idx" ON "classifications" USING btree ("repeat_signal");--> statement-breakpoint
CREATE INDEX "classifications_city_idx" ON "classifications" USING btree ("city");--> statement-breakpoint
CREATE INDEX "classifications_household_idx" ON "classifications" USING btree ("household_type");--> statement-breakpoint
CREATE INDEX "classifications_discovery_idx" ON "classifications" USING btree ("discovery_channel");--> statement-breakpoint
CREATE INDEX "classifications_themes_idx" ON "classifications" USING gin ("themes");--> statement-breakpoint
CREATE UNIQUE INDEX "golden_set_seed_item_uq" ON "golden_set" USING btree ("seed","item_id");--> statement-breakpoint
CREATE UNIQUE INDEX "items_dedupe_hash_uq" ON "items" USING btree ("dedupe_hash");--> statement-breakpoint
CREATE INDEX "items_source_idx" ON "items" USING btree ("source_id");--> statement-breakpoint
CREATE INDEX "items_voice_demo_idx" ON "items" USING btree ("voice","is_demo");--> statement-breakpoint
CREATE INDEX "items_posted_at_idx" ON "items" USING btree ("posted_at");--> statement-breakpoint
CREATE INDEX "items_tsv_idx" ON "items" USING gin ("tsv");--> statement-breakpoint
CREATE UNIQUE INDEX "themes_version_code_uq" ON "themes" USING btree ("version","code");