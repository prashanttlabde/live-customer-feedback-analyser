import { writeFileSync } from "node:fs";
import { createDb } from "@/db/client";
import { evidenceExport } from "@/evidence/service";
import { requireEnv } from "./db-client";

async function main() {
  const md = await evidenceExport(createDb(requireEnv("DATABASE_URL_ADMIN")));
  writeFileSync("docs/pilot/evidence-log.md", md);
  console.log(
    "Wrote docs/pilot/evidence-log.md (paste it into a Google Doc and set anyone-with-link view).",
  );
}
main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
