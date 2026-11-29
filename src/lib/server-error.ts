/** A coarse, non-sensitive reason for a 500, so a deployment problem can be told apart from a code bug. */
export function serverErrorCode(error: unknown): string {
  const text = String(error);
  const missing = text.match(/\b([A-Z][A-Z0-9_]{3,}) is not set/);
  if (missing) return `config_missing:${missing[1]}`;
  if (/ENOENT/i.test(text)) return "file_missing";
  if (/neon|database|relation|permission denied|fetch failed/i.test(text))
    return "database";
  return "unknown";
}
