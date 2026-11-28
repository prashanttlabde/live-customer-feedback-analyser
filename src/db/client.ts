import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { getAppMode } from "@/lib/config";
import * as schema from "./schema";

export function createDb(url: string) {
  return drizzle(neon(url), { schema });
}

export type Db = ReturnType<typeof createDb>;

/** Admin mode uses the write role; viewer mode only ever sees the read-only role. */
export function getDb(): Db {
  const key = getAppMode() === "admin" ? "DATABASE_URL_ADMIN" : "DATABASE_URL";
  const value = process.env[key];
  if (!value) throw new Error(`${key} is not set`);
  return createDb(value);
}
