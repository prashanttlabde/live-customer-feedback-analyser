import { describe, expect, it } from "vitest";
import { parseCsv } from "@/lib/csv";
import {
  parseCsvImport,
  parseDocument,
  parsePasteImport,
} from "@/pipeline/parse-import";

describe("parseCsv", () => {
  it("handles quotes, escaped quotes, embedded commas and newlines", () => {
    const rows = parseCsv('a,b\n"x, y","say ""hi""\nthere"\n');
    expect(rows).toEqual([
      ["a", "b"],
      ["x, y", 'say "hi"\nthere'],
    ]);
  });

  it("handles CRLF and a BOM", () => {
    expect(parseCsv("﻿a,b\r\n1,2\r\n")).toEqual([
      ["a", "b"],
      ["1", "2"],
    ]);
  });
});

describe("parseCsvImport", () => {
  it("maps aliased columns and ignores username columns", () => {
    const csv =
      "user_name,Review,Stars,Date\nsomeone,Nice work on the sofa,5,2026-01-05\n,,3,\n";
    const { items, skippedRows } = parseCsvImport(csv);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      text: "Nice work on the sofa",
      rating: 5,
    });
    expect(items[0].postedAt?.toISOString().slice(0, 10)).toBe("2026-01-05");
    expect(JSON.stringify(items)).not.toContain("someone");
    expect(skippedRows).toBe(1);
  });

  it("rejects CSVs without a text column", () => {
    expect(() => parseCsvImport("a,b\n1,2\n")).toThrow(/text column/);
  });

  it("nulls out-of-range ratings", () => {
    const { items } = parseCsvImport(
      "text,rating\nsome long enough review text here,9\n",
    );
    expect(items[0].rating).toBeNull();
  });
});

describe("parsePasteImport", () => {
  it("splits on --- lines", () => {
    const { items } = parsePasteImport(
      "first post here\n---\nsecond post here\n---\n",
    );
    expect(items.map((i) => i.text)).toEqual([
      "first post here",
      "second post here",
    ]);
  });
});

describe("parseDocument", () => {
  const doc =
    "Intro paragraph line one\nstill the same one.\n\nSecond paragraph here.";

  it("splits by paragraph", () => {
    const { items } = parseDocument(doc, "paragraph");
    expect(items.map((i) => i.text)).toEqual([
      "Intro paragraph line one still the same one.",
      "Second paragraph here.",
    ]);
  });

  it("joins continuation paragraphs into speaker turns", () => {
    const transcript =
      "Operator: Welcome to the call.\n\nAnalyst: What about repeat rates?\n\nThey continue here.";
    const { items } = parseDocument(transcript, "turn");
    expect(items).toHaveLength(2);
    expect(items[1].text).toBe(
      "Analyst: What about repeat rates? They continue here.",
    );
  });
});
