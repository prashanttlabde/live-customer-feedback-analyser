import { connection } from "next/server";
import { cache } from "react";
import { getDb } from "@/db/client";
import { withDbRetry } from "@/db/retry";
import { loadClassified, type LoadedClassification } from "@/analysis/load";
import { getAppMode } from "./config";
import { loadThemes, type ThemeFile } from "./themes";
import { getVisibleRun, type VisibleRun } from "./visible-run";

export type AnalysisData = {
  run: VisibleRun | null;
  data: LoadedClassification[];
  themes: ThemeFile;
  minN: number;
};

/** Classified items for the visible run (approved for viewers). One cached read per request. */
export const getAnalysisData = cache(async (): Promise<AnalysisData> => {
  const themes = loadThemes();
  const minN = Number.parseInt(process.env.MIN_N_FOR_CUTS ?? "15", 10);
  // Never touch the database while Next prerenders at build time.
  await connection();
  const db = getDb();
  const run = await withDbRetry(() => getVisibleRun(db, getAppMode()));
  if (!run) return { run: null, data: [], themes, minN };
  const data = await withDbRetry(() =>
    loadClassified(db, {
      promptVersion: run.promptVersion,
      themesVersion: run.themesVersion,
      model: run.model,
    }),
  );
  return { run, data, themes, minN };
});
