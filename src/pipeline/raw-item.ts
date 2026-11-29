import { z } from "zod";

/** What every connector and importer produces before cleaning. Reviewer identity is never carried. */
export const rawItemSchema = z.object({
  text: z.string(),
  rating: z.number().int().min(1).max(5).nullable().default(null),
  postedAt: z.date().nullable().default(null),
  externalId: z.string().nullable().default(null),
  publicUrl: z.string().nullable().default(null),
  /** Market for this item when the source states it per row (for example a reviewer country). */
  market: z.string().nullable().optional(),
});

export type RawItem = z.infer<typeof rawItemSchema>;
