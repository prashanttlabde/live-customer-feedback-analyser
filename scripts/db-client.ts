import { neon } from "@neondatabase/serverless";

export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set (load .env.local)`);
  return value;
}

export function adminSql() {
  return neon(requireEnv("DATABASE_URL_ADMIN"));
}
