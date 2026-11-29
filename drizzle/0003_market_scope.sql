ALTER TABLE "import_batches" ADD COLUMN "market" text;--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "market" text;--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "market_method" text;--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "in_scope_india" boolean DEFAULT true NOT NULL;--> statement-breakpoint
CREATE INDEX "items_in_scope_idx" ON "items" USING btree ("in_scope_india");