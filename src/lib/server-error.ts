/** A coarse, non-sensitive reason for a 500, so a deployment problem can be told apart from a code bug. */
export function serverErrorCode(
  error: unknown,
): "config_missing" | "file_missing" | "database" | "unknown" {
  const text = String(error);
  if (/is not set/i.test(text)) return "config_missing";
  if (/ENOENT/i.test(text)) return "file_missing";
  if (/neon|database|relation|permission denied|fetch failed/i.test(text))
    return "database";
  return "unknown";
}
