import { describe, expect, it } from "vitest";
import { containsPii, scrubPii } from "@/lib/pii";

describe("scrubPii", () => {
  it("removes emails", () => {
    const out = scrubPii("mail me at someone.name+x@example.co.in please");
    expect(out).toBe("mail me at [email] please");
  });

  it.each([
    "call 9876543210 now",
    "call +91 98765 43210 now",
    "call +91-9876543210 now",
    "call 098765 43210 now",
    "call 98765-43210 now",
  ])("removes Indian phone formats: %s", (input) => {
    const out = scrubPii(input);
    expect(out).toContain("[phone]");
    expect(out).not.toMatch(/\d{5}/);
  });

  it("removes links and handles", () => {
    expect(scrubPii("see https://x.com/abc?q=1 and www.foo.com/bar")).toBe(
      "see [link] and [link]",
    );
    expect(scrubPii("thanks @some_user for it")).toBe("thanks [handle] for it");
  });

  it("removes address fragments and pincodes", () => {
    expect(scrubPii("lives at Flat No 402, Green Park")).toContain("[address]");
    expect(scrubPii("Bangalore 560001 was fine")).toBe(
      "Bangalore [pincode] was fine",
    );
  });

  it("keeps ordinary review text", () => {
    const text =
      "The cleaner came 2 hours late but did a good job for 1500 rupees";
    expect(scrubPii(text)).toBe(text);
  });

  it("leaves Hindi text untouched", () => {
    const text = "सर्विस बहुत अच्छी थी";
    expect(scrubPii(text)).toBe(text);
  });

  it("containsPii flags raw PII and passes scrubbed output", () => {
    const raw = "reach me at a@b.com or 9876543210";
    expect(containsPii(raw)).toBe(true);
    expect(containsPii(scrubPii(raw))).toBe(false);
  });
});
