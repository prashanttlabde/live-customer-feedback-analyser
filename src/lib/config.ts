import { connection } from "next/server";

export type AppMode = "viewer" | "admin";

/** Defaults to viewer so a missing variable can never expose admin controls. */
export function getAppMode(): AppMode {
  return process.env.APP_MODE === "admin" ? "admin" : "viewer";
}

/** Reads the mode at request time so it is never baked in at build time. */
export async function getRequestMode(): Promise<AppMode> {
  await connection();
  return getAppMode();
}

export const SITE_NAME =
  process.env.NEXT_PUBLIC_SITE_NAME ?? "UC Discovery Engine";

export const DISCLAIMER =
  "Independent student project. Not affiliated with Urban Company. Uses only public data.";

export const VIEWER_NOTICE =
  "Viewer mode: results are loaded from the database and run buttons are hidden. Set APP_MODE=admin locally to run the steps.";
