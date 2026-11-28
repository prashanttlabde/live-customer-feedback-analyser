import { randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { adminSql, requireEnv } from "./db-client";

const ENV_FILE = ".env.local";

async function main(): Promise<void> {
  const sql = adminSql();
  const existing =
    await sql`select 1 from pg_roles where rolname = 'app_viewer'`;
  if (existing.length > 0) {
    console.log("app_viewer already exists; nothing changed.");
    return;
  }

  const password = randomBytes(24).toString("hex");
  // CREATE ROLE cannot take bind parameters, so the generated hex password is inlined.
  await sql.query(`CREATE ROLE app_viewer LOGIN PASSWORD '${password}'`);
  await sql`GRANT USAGE ON SCHEMA public TO app_viewer`;
  await sql`GRANT SELECT ON ALL TABLES IN SCHEMA public TO app_viewer`;
  await sql`GRANT SELECT, USAGE ON ALL SEQUENCES IN SCHEMA public TO app_viewer`;
  await sql`GRANT INSERT, UPDATE, DELETE ON rate_limits TO app_viewer`;
  await sql`ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON TABLES TO app_viewer`;

  const url = new URL(requireEnv("DATABASE_URL_ADMIN"));
  url.username = "app_viewer";
  url.password = password;

  const current = readFileSync(ENV_FILE, "utf8").split("\n");
  const kept = current.filter((line) => !line.startsWith("DATABASE_URL="));
  kept.push(`DATABASE_URL=${url.toString()}`);
  writeFileSync(ENV_FILE, kept.join("\n").replace(/\n+$/, "\n"));
  console.log(
    "Created app_viewer and wrote DATABASE_URL to .env.local (value not printed).",
  );
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
