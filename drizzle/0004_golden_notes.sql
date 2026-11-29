CREATE TABLE "golden_notes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"seed" integer NOT NULL,
	"item_id" uuid NOT NULL,
	"failure_type" text NOT NULL,
	"note" text NOT NULL,
	"ai_draft" text,
	"drafted_by" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"model" text,
	"prompt_version" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "golden_notes" ADD CONSTRAINT "golden_notes_item_id_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "golden_notes_seed_item_uq" ON "golden_notes" USING btree ("seed","item_id");
--> statement-breakpoint
-- The read-only production role may read golden notes, never write them.
GRANT SELECT ON "golden_notes" TO "app_viewer";
