import { describe, expect, it } from "vitest";
import {
  checkLimits,
  hashIp,
  recordTokens,
  type CounterStore,
} from "@/lib/ratelimit";

function memoryStore(): CounterStore & { data: Map<string, number> } {
  const data = new Map<string, number>();
  return {
    data,
    async increment(key, by = 1) {
      data.set(key, (data.get(key) ?? 0) + by);
      return data.get(key) as number;
    },
    async read(key) {
      return data.get(key) ?? 0;
    },
  };
}

const params = {
  endpoint: "ask",
  ipHash: "abc",
  perHour: 3,
  dailyTokenCap: 1000,
  now: new Date("2026-12-01T10:30:00Z"),
};

describe("checkLimits", () => {
  it("blocks the N+1th request in the same hour", async () => {
    const store = memoryStore();
    const results = [];
    for (let i = 0; i < 4; i += 1)
      results.push(await checkLimits(store, params));
    expect(results.map((r) => r.allowed)).toEqual([true, true, true, false]);
    expect(results[3]).toEqual({ allowed: false, reason: "rate" });
  });

  it("resets in the next hour and is separate per IP and endpoint", async () => {
    const store = memoryStore();
    for (let i = 0; i < 4; i += 1) await checkLimits(store, params);
    expect(
      (
        await checkLimits(store, {
          ...params,
          now: new Date("2026-12-01T11:00:00Z"),
        })
      ).allowed,
    ).toBe(true);
    expect(
      (await checkLimits(store, { ...params, ipHash: "other" })).allowed,
    ).toBe(true);
    expect(
      (await checkLimits(store, { ...params, endpoint: "classify" })).allowed,
    ).toBe(true);
  });

  it("stops everything once the daily token cap is reached", async () => {
    const store = memoryStore();
    await recordTokens(store, 1000, params.now);
    expect(await checkLimits(store, params)).toEqual({
      allowed: false,
      reason: "daily_cap",
    });
  });
});

describe("hashIp", () => {
  it("is stable, short and does not contain the address", () => {
    expect(hashIp("1.2.3.4")).toBe(hashIp("1.2.3.4"));
    expect(hashIp("1.2.3.4")).not.toBe(hashIp("1.2.3.5"));
    expect(hashIp("1.2.3.4")).not.toContain("1.2.3.4");
  });
});
