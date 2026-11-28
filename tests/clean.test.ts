import { describe, expect, it } from "vitest";
import { cleanText } from "@/pipeline/clean";
import {
  dedupeHash,
  detectLanguage,
  normalizeText,
  wordCount,
} from "@/lib/text";

describe("text helpers", () => {
  it("normalises whitespace and zero-width characters", () => {
    expect(normalizeText("  a​  b\n\nc ")).toBe("a b c");
  });

  it("counts words", () => {
    expect(wordCount("one two  three")).toBe(3);
    expect(wordCount("   ")).toBe(0);
  });

  it("dedupe hash ignores case, punctuation and spacing", () => {
    expect(dedupeHash("Great service, loved it!")).toBe(
      dedupeHash("great  service loved it"),
    );
    expect(dedupeHash("great service")).not.toBe(dedupeHash("bad service"));
  });

  it("detects English, Hindi and Hinglish", () => {
    expect(
      detectLanguage("The cleaner arrived on time and did a good job"),
    ).toBe("en");
    expect(detectLanguage("सर्विस बहुत अच्छी थी और समय पर आए")).toBe("hi");
    expect(
      detectLanguage(
        "service bahut accha tha lekin paise zyada liye aur kaam nahi hua",
      ),
    ).toBe("hinglish");
  });
});

describe("cleanText", () => {
  it("drops items shorter than five words", () => {
    expect(cleanText("Very good service")).toEqual({
      ok: false,
      reason: "too_short",
    });
    expect(cleanText("   ")).toEqual({ ok: false, reason: "empty" });
  });

  it("scrubs PII before counting words and hashing", () => {
    const result = cleanText(
      "Call 9876543210 for the fantastic deep cleaning service",
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.text).toContain("[phone]");
      expect(result.value.text).not.toContain("9876543210");
    }
  });

  it("is idempotent", () => {
    const first = cleanText(
      "Mail a@b.com about the really slow AC repair visit",
    );
    expect(first.ok).toBe(true);
    if (first.ok) {
      const second = cleanText(first.value.text);
      expect(second).toEqual(first);
    }
  });
});
