import { neon } from "@neondatabase/serverless";
import { requireEnv } from "./db-client";

async function denied(run: () => Promise<unknown>): Promise<boolean> {
  try {
    await run();
    return false;
  } catch (error) {
    return /permission denied/i.test(String(error));
  }
}

async function main(): Promise<void> {
  const sql = neon(requireEnv("DATABASE_URL"));
  const checks: [string, boolean][] = [];

  const rows = await sql`select current_user as u`;
  checks.push(["connects as app_viewer", rows[0].u === "app_viewer"]);

  await sql`select count(*) from items`;
  checks.push(["can SELECT content tables", true]);

  checks.push([
    "cannot INSERT into items",
    await denied(
      () => sql`insert into items (source_id, text, voice, dedupe_hash)
                values (gen_random_uuid(), 'x', 'customer', 'x')`,
    ),
  ]);
  checks.push([
    "cannot UPDATE sources",
    await denied(() => sql`update sources set name = name`),
  ]);
  checks.push([
    "cannot DELETE runs",
    await denied(() => sql`delete from runs`),
  ]);
  checks.push([
    "cannot CREATE tables",
    await denied(() => sql`create table t_probe (id int)`),
  ]);

  await sql`insert into rate_limits (key, count) values ('role-test', 1)`;
  await sql`delete from rate_limits where key = 'role-test'`;
  checks.push(["can write rate_limits", true]);

  let failed = 0;
  for (const [name, ok] of checks) {
    console.log(`${ok ? "PASS" : "FAIL"}  ${name}`);
    if (!ok) failed += 1;
  }
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
