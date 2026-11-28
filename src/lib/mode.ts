import { timingSafeEqual } from "node:crypto";
import { getAppMode } from "./config";

function forbidden(message: string): Response {
  return Response.json({ error: message }, { status: 403 });
}

function tokenMatches(provided: string | null, expected: string): boolean {
  if (provided === null) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Guard for every content-mutating route. Returns a 403 Response to send back,
 * or null when the request may proceed. Viewer mode never proceeds.
 */
export function guardMutation(request: Request): Response | null {
  if (getAppMode() !== "admin") {
    return forbidden("Mutations are disabled in viewer mode");
  }
  const expected = process.env.ADMIN_TOKEN;
  if (
    expected &&
    !tokenMatches(request.headers.get("x-admin-token"), expected)
  ) {
    return forbidden("Missing or invalid admin token");
  }
  return null;
}
