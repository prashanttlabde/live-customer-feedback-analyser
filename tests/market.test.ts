import { describe, expect, it } from "vitest";
import {
  detectNonIndiaMarket,
  normaliseMarket,
  resolveMarket,
} from "@/lib/market";

describe("resolveMarket: the three required fixtures", () => {
  it("an India Play Store item is in scope", () => {
    const r = resolveMarket({
      sourceMarket: "IN",
      text: "The AC technician arrived on time and fixed the leak properly.",
    });
    expect(r).toEqual({ market: "IN", method: "source", inScopeIndia: true });
  });

  it('an item mentioning "50 SR" is out of scope (heuristic)', () => {
    const r = resolveMarket({
      sourceMarket: null,
      text: "They charged me 50 SR extra for the same service.",
    });
    expect(r).toEqual({
      market: "SA",
      method: "heuristic",
      inScopeIndia: false,
    });
  });

  it('an item from a source labelled "other markets" is out of scope', () => {
    const r = resolveMarket({
      sourceMarket:
        "Trustpilot: Urban Company (other markets, excl. Australia)",
      text: "Cleaner was late again.",
    });
    expect(r.market).toBe("other");
    expect(r.method).toBe("source");
    expect(r.inScopeIndia).toBe(false);
  });
});

describe("resolveMarket rules", () => {
  it("keeps unknown items with no non-India signal in scope", () => {
    expect(
      resolveMarket({
        text: "Good service and quick booking process overall.",
      }),
    ).toEqual({ market: "unknown", method: null, inScopeIndia: true });
  });

  it("a market stated by the source wins over text signals", () => {
    expect(
      resolveMarket({
        sourceMarket: "IN",
        text: "A friend in Dubai recommended it",
      }).inScopeIndia,
    ).toBe(true);
  });

  it("excludes explicit non-India markets", () => {
    expect(resolveMarket({ sourceMarket: "AE", text: "ok" }).inScopeIndia).toBe(
      false,
    );
  });
});

describe("detectNonIndiaMarket", () => {
  it.each([
    ["Paid 120 AED for deep cleaning", "AE"],
    ["lives in Dubai and booked it", "AE"],
    ["cost SAR 200", "SA"],
    ["Riyadh branch was slow", "SA"],
    ["Charged $102 SGD for AC wash", "SG"],
    ["Booked in Sydney last week", "AU"],
    ["cost 40 GBP", "GB"],
    ["It was $50 which is too much", "US"],
  ])("%s -> %s", (text, market) => {
    expect(detectNonIndiaMarket(text)).toBe(market);
  });

  it.each([
    "Paid Rs 500 for the sofa cleaning in Bangalore",
    "Charged ₹1500 for the AC service",
    "The sr technician came late",
    "Mumbai monsoon made the booking harder",
  ])("does not flag Indian or neutral text: %s", (text) => {
    expect(detectNonIndiaMarket(text)).toBeNull();
  });
});

describe("normaliseMarket", () => {
  it("maps codes, names and labels", () => {
    expect(normaliseMarket("in")).toBe("IN");
    expect(normaliseMarket("India")).toBe("IN");
    expect(normaliseMarket("other markets")).toBe("other");
    expect(normaliseMarket("UAE")).toBe("AE");
    expect(normaliseMarket("")).toBe("unknown");
    expect(normaliseMarket(null)).toBe("unknown");
    expect(normaliseMarket("NL")).toBe("other");
  });
});
