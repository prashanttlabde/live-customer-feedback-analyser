import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { getAppMode } from "@/lib/config";
import * as schema from "./schema";

/** Admin mode uses the write role; viewer mode only ever sees the read-only role. */
function connectionString(): string {
  const key = getAppMode() === "admin" ? "DATABASE_URL_ADMIN" : "DATABASE_URL";
  const value = process.env[key];
  if (!value) throw new Error(`${key} is not set`);
  return value;
}

export function getDb() {
  return drizzle(neon(connectionString()), { schema });
}
