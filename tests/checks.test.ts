import { describe, expect, it } from "vitest";
import { blockingFailures } from "@/checks/run-checks";
import { fail, pass } from "@/checks/types";

describe("check results", () => {
  it("a failing blocking check is a fail; a failing advisory check is only a warning", () => {
    expect(fail("a", "A", true, {}).status).toBe("fail");
    expect(fail("b", "B", false, {}).status).toBe("warn");
  });

  it("only blocking checks that did not pass stop approval", () => {
    const results = [
      pass("a", "A", true),
      fail("b", "B", false, {}),
      fail("c", "C", true, { why: "x" }),
    ];
    expect(blockingFailures(results).map((r) => r.key)).toEqual(["c"]);
    expect(
      blockingFailures([pass("a", "A", true), fail("b", "B", false, {})]),
    ).toEqual([]);
  });
});

describe("answerText (PII check input)", () => {
  it("includes the visible text but not statistics, so decimals are not mistaken for phone numbers", async () => {
    const { answerText } = await import("@/checks/run-checks");
    const { containsPii } = await import("@/lib/pii");
    const json = {
      answer: "Only 1 of 214 items (0.5%) mentioned local providers.",
      stats: [
        {
          label: "Alternative mentioned: local_provider",
          k: 1,
          n: 214,
          share: 0.004672897196261682,
          low: 0.0008283106,
          high: 0.02584016,
        },
      ],
      quotes: [{ quote: "call my local mechanic", itemId: "x" }],
      extra: [],
      limitations: ["Small sample."],
    };
    expect(containsPii(JSON.stringify(json))).toBe(true);
    expect(containsPii(answerText(json))).toBe(false);
    expect(containsPii(answerText({ answer: "Reach me on 9876543210" }))).toBe(
      true,
    );
  });
});
