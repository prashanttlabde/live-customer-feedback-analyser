import { parseArgs } from "node:util";
import { createDb } from "@/db/client";
import {
  approveRun,
  blockingFailures,
  DEFAULT_CHECK_CONFIG,
  runAllChecks,
  storeChecks,
  type CheckConfig,
} from "@/checks/run-checks";
import { getVisibleRun } from "@/lib/visible-run";
import { requireEnv } from "./db-client";

const { values } = parseArgs({
  options: { approve: { type: "boolean", default: false } },
});

async function main() {
  const db = createDb(requireEnv("DATABASE_URL_ADMIN"));
  const run = await getVisibleRun(db, "admin");
  if (!run) throw new Error("No run to check.");
  const config: CheckConfig = {
    ...DEFAULT_CHECK_CONFIG,
    minN: Number.parseInt(process.env.MIN_N_FOR_CUTS ?? "15", 10),
  };
  const outcome = values.approve
    ? await approveRun(db, run, config)
    : { approved: false, results: await runAllChecks(db, run, config) };
  if (!values.approve) await storeChecks(db, run.id, outcome.results);
  for (const r of outcome.results)
    console.log(
      `${r.status.toUpperCase().padEnd(4)} ${r.blocking ? "[blocking]" : "[advisory]"} ${r.label} ${JSON.stringify(r.details)}`,
    );
  const blocked = blockingFailures(outcome.results);
  console.log(
    values.approve
      ? outcome.approved
        ? "RUN APPROVED AND PUBLISHED"
        : `NOT APPROVED: ${blocked.length} blocking check(s) failing`
      : `${blocked.length} blocking check(s) failing`,
  );
}
main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
