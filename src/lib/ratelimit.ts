import { createHash } from "node:crypto";
import { sql } from "drizzle-orm";
import type { Db } from "@/db/client";

/** The viewer role may write only to rate_limits, so all counters live there. */
export interface CounterStore {
  /** Adds `by` to the counter and returns the new count. */
  increment(key: string, by?: number): Promise<number>;
  read(key: string): Promise<number>;
}

export function pgCounterStore(db: Db): CounterStore {
  return {
    async increment(key, by = 1) {
      const res = await db.execute(sql`
        insert into rate_limits (key, count, window_start) values (${key}, ${by}, now())
        on conflict (key) do update set count = rate_limits.count + ${by}
        returning count`);
      if (Math.random() < 0.02) {
        await db.execute(
          sql`delete from rate_limits where window_start < now() - interval '3 days'`,
        );
      }
      return Number(res.rows[0]?.count ?? 0);
    },
    async read(key) {
      const res = await db.execute(
        sql`select count from rate_limits where key = ${key}`,
      );
      return Number(res.rows[0]?.count ?? 0);
    },
  };
}

export function hashIp(ip: string): string {
  const pepper = process.env.IP_HASH_SALT ?? "uc-discovery-engine";
  return createHash("sha256")
    .update(`${pepper}:${ip}`)
    .digest("hex")
    .slice(0, 24);
}

export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  return (
    forwarded?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "unknown"
  );
}

const hourBucket = (now: Date) => now.toISOString().slice(0, 13);
const dayBucket = (now: Date) => now.toISOString().slice(0, 10);

export type LimitDecision =
  { allowed: true } | { allowed: false; reason: "rate" | "daily_cap" };

/**
 * Per-IP hourly limit for one endpoint, plus a shared daily token cap.
 * The request is counted before it runs, so concurrent bursts cannot slip past the limit.
 */
export async function checkLimits(
  store: CounterStore,
  params: {
    endpoint: string;
    ipHash: string;
    perHour: number;
    dailyTokenCap: number;
    now?: Date;
  },
): Promise<LimitDecision> {
  const now = params.now ?? new Date();
  if (
    (await store.read(`daily_tokens:${dayBucket(now)}`)) >= params.dailyTokenCap
  ) {
    return { allowed: false, reason: "daily_cap" };
  }
  const used = await store.increment(
    `${params.endpoint}:${params.ipHash}:${hourBucket(now)}`,
  );
  return used > params.perHour
    ? { allowed: false, reason: "rate" }
    : { allowed: true };
}

export async function recordTokens(
  store: CounterStore,
  tokens: number,
  now = new Date(),
): Promise<void> {
  if (tokens > 0)
    await store.increment(`daily_tokens:${dayBucket(now)}`, tokens);
}

export function envInt(name: string, fallback: number): number {
  const n = Number.parseInt(process.env[name] ?? "", 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}
