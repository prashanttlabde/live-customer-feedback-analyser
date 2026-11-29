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
