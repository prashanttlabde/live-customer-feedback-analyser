import { sql } from "drizzle-orm";
import { connection } from "next/server";
import { getDb } from "@/db/client";
import { getAppMode } from "@/lib/config";

export async function GET(): Promise<Response> {
  await connection();
  const mode = getAppMode();
  try {
    await getDb().execute(sql`select 1`);
    return Response.json({ status: "ok", mode, database: "connected" });
  } catch (error) {
    console.error(
      JSON.stringify({ event: "health_db_error", message: String(error) }),
    );
    return Response.json(
      { status: "degraded", mode, database: "unreachable" },
      { status: 503 },
    );
  }
}
