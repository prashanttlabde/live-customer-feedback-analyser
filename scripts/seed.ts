import { createHash } from "node:crypto";
import { adminSql } from "./db-client";

const DEMO_SOURCE = "DEMO DATA source";
const DEMO_TEXTS = [
  "DEMO DATA placeholder item one, not a real review and never published.",
  "DEMO DATA placeholder item two, used only to check the empty-state wiring.",
  "DEMO DATA placeholder item three, excluded from downloads and checks.",
];

const hash = (text: string) => createHash("sha256").update(text).digest("hex");

async function clearDemo(): Promise<void> {
  const sql = adminSql();
  await sql`delete from items where is_demo`;
  await sql`delete from import_batches where is_demo`;
  await sql`delete from sources where is_demo`;
  console.log("Removed all demo rows.");
}

async function seed(): Promise<void> {
  const sql = adminSql();
  const found =
    await sql`select id from sources where is_demo and name = ${DEMO_SOURCE}`;
  let sourceId: string;
  if (found.length > 0) {
    sourceId = found[0].id as string;
  } else {
    const rows = await sql`
      insert into sources (type, name, access_method, access_note, status, is_demo)
      values ('demo', ${DEMO_SOURCE}, 'none', 'Placeholder source for UI wiring only', 'demo', true)
      returning id`;
    sourceId = rows[0].id as string;
  }
  const batch = await sql`
    insert into import_batches (source_id, method, row_count, kept_count, notes, is_demo)
    values (${sourceId}, 'seed', ${DEMO_TEXTS.length}, ${DEMO_TEXTS.length}, 'DEMO DATA', true)
    returning id`;
  for (const text of DEMO_TEXTS) {
    await sql`
      insert into items (source_id, batch_id, text, voice, dedupe_hash, language, is_demo)
      values (${sourceId}, ${batch[0].id}, ${text}, 'customer', ${hash(text)}, 'en', true)
      on conflict (dedupe_hash) do nothing`;
  }
  console.log("Seeded demo rows (is_demo = true).");
}

(process.argv.includes("--clear") ? clearDemo() : seed()).catch(
  (error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  },
);
