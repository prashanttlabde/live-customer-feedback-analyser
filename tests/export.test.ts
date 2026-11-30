import { describe, expect, it } from "vitest";
import { toCsv } from "@/lib/csv-write";
import { parseCsv } from "@/lib/csv";
import { containsPii } from "@/lib/pii";
import { DATA_DICTIONARY } from "@/export/datasets";

describe("toCsv", () => {
  it("round-trips commas, quotes and newlines through the parser", () => {
    const rows = [{ a: 'say "hi", ok', b: "line1\nline2", c: null, d: 5 }];
    const parsed = parseCsv(toCsv(rows));
    expect(parsed[0]).toEqual(["a", "b", "c", "d"]);
    expect(parsed[1]).toEqual(['say "hi", ok', "line1\nline2", "", "5"]);
  });

  it("neutralises spreadsheet formulas", () => {
    const out = toCsv([
      {
        x: '=HYPERLINK("http://evil")',
        y: "+1",
        z: "-2",
        w: "@cmd",
        ok: "plain",
      },
    ]);
    expect(out).toContain("'=HYPERLINK");
    expect(out).toContain("'+1");
    expect(out).toContain("'-2");
    expect(out).toContain("'@cmd");
    expect(out.split("\n")[1].endsWith(",plain")).toBe(true);
  });

  it("leaves real negative numbers untouched but still guards numeric-looking text", () => {
    const out = toCsv([{ n: -1.5, t: "-1.5" }]);
    expect(out.split("\n")[1]).toBe("-1.5,'-1.5");
  });

  it("serialises objects as JSON and writes headers for empty data", () => {
    expect(toCsv([{ a: { b: 1 } }])).toContain('"{""b"":1}"');
    expect(toCsv([], ["a", "b"])).toBe("a,b\n");
  });
});

describe("data dictionary", () => {
  it("documents every download and the safeguards, and contains no personal data", () => {
    for (const heading of [
      "## items",
      "## classifications",
      "## themes",
      "## ranking",
      "## evidence",
      "## answers",
    ]) {
      expect(DATA_DICTIONARY).toContain(heading);
    }
    expect(DATA_DICTIONARY).toContain("20 words");
    expect(containsPii(DATA_DICTIONARY)).toBe(false);
  });
});
