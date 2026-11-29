import { describe, expect, it } from "vitest";
import { candidateThemes, groupUnmetNeeds, unmetKey } from "@/analysis/unmet";

describe("unmet-need grouping", () => {
  it("normalises word order, case and plurals", () => {
    expect(unmetKey("Reminder for the next cleaning")).toBe(
      unmetKey("next cleaning reminders"),
    );
  });

  it("counts identical needs together and ignores empties", () => {
    const groups = groupUnmetNeeds([
      "Reminder for next cleaning",
      "next cleaning reminders",
      "same pro again",
      "the",
    ]);
    expect(groups[0]).toMatchObject({ count: 2 });
    expect(groups).toHaveLength(2);
  });

  it("rolls phrases up by shared keyword and respects the minimum count", () => {
    const c = candidateThemes(
      [
        "refund for cancelled booking",
        "faster refund",
        "refund status tracking",
        "same professional",
      ],
      3,
    );
    expect(c.map((x) => [x.keyword, x.count])).toEqual([["refund", 3]]);
  });
});
