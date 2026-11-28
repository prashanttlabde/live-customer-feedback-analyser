import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const API_DIR = "src/app/api";
/** Viewer-safe POST routes: they write only to rate_limits, never to content tables. */
const VIEWER_SAFE_POST_ROUTES = new Set([
  "src/app/api/ask/route.ts",
  "src/app/api/classify/route.ts",
]);

function routeFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return routeFiles(path);
    return name === "route.ts" ? [path] : [];
  });
}

describe("API route guards", () => {
  it("every mutating handler calls guardMutation unless explicitly viewer-safe", () => {
    const offenders = routeFiles(API_DIR).filter((file) => {
      if (VIEWER_SAFE_POST_ROUTES.has(file)) return false;
      const source = readFileSync(file, "utf8");
      const mutates =
        /export\s+(async\s+)?function\s+(POST|PUT|PATCH|DELETE)\b/.test(source);
      return mutates && !source.includes("guardMutation(");
    });
    expect(offenders).toEqual([]);
  });
});
