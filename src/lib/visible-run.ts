import { desc, eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { runs } from "@/db/schema";
import type { AppMode } from "./config";

export type VisibleRun = {
  id: string;
  status: "draft" | "paused" | "approved";
  promptVersion: string;
  themesVersion: string;
  model: string;
};

/** Viewers only ever see the latest approved run; admin mode also sees the working draft. */
export async function getVisibleRun(
  db: Db,
  mode: AppMode,
): Promise<VisibleRun | null> {
  const [approved] = await db
    .select()
    .from(runs)
    .where(eq(runs.status, "approved"))
    .orderBy(desc(runs.approvedAt))
    .limit(1);
  const chosen =
    approved ??
    (mode === "admin"
      ? (await db.select().from(runs).orderBy(desc(runs.createdAt)).limit(1))[0]
      : undefined);
  if (!chosen) return null;
  const prompts = chosen.promptVersions as { classify?: string };
  const models = chosen.models as { classify?: string };
  if (!prompts.classify || !models.classify || !chosen.themesVersion)
    return null;
  return {
    id: chosen.id,
    status: chosen.status,
    promptVersion: prompts.classify,
    themesVersion: chosen.themesVersion,
    model: models.classify,
  };
}
