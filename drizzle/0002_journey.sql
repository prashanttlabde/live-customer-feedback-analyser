CREATE TYPE "public"."journey_status" AS ENUM('draft', 'approved');--> statement-breakpoint
CREATE TABLE "journey_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"status" "journey_status" DEFAULT 'draft' NOT NULL,
	"prompt_version" text NOT NULL,
	"model" text NOT NULL,
	"scope" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"paused_until" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"approved_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "journey_tags" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"journey_run_id" uuid NOT NULL,
	"item_id" uuid NOT NULL,
	"primary_step" text NOT NULL,
	"secondary_steps" text[] NOT NULL,
	"experience" text NOT NULL,
	"user_stage_hint" text NOT NULL,
	"sentiment" smallint NOT NULL,
	"evidence_quote" text NOT NULL,
	"evidence_quote_en" text,
	"confidence" integer NOT NULL,
	"reasoning" text NOT NULL,
	"tagged_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "journey_tags" ADD CONSTRAINT "journey_tags_journey_run_id_journey_runs_id_fk" FOREIGN KEY ("journey_run_id") REFERENCES "public"."journey_runs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "journey_tags" ADD CONSTRAINT "journey_tags_item_id_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "journey_tags_run_item_uq" ON "journey_tags" USING btree ("journey_run_id","item_id");--> statement-breakpoint
CREATE INDEX "journey_tags_step_idx" ON "journey_tags" USING btree ("primary_step");
--> statement-breakpoint
-- The read-only production role may read the journey tables, never write them.
GRANT SELECT ON "journey_runs", "journey_tags" TO "app_viewer";
