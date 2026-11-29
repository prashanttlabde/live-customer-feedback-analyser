import { defineConfig } from "drizzle-kit";

const url = process.env.DATABASE_URL_ADMIN;
if (!url) throw new Error("DATABASE_URL_ADMIN is not set (load .env.local)");

export default defineConfig({
  schema: ["./src/db/schema.ts", "./src/db/journey-schema.ts"],
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: { url },
});
