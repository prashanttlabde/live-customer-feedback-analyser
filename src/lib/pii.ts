/**
 * PII scrubbing. Runs before any text is stored or sent to an LLM.
 * Replaces emails, phone numbers, links, @handles and address fragments.
 */

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const URL_LIKE = /\b(?:https?:\/\/|www\.)\S+/gi;
const HANDLE = /(^|[^\w@])@[A-Za-z0-9_.]{2,}/g;
// Indian mobiles (optional +91/0 prefix, optional spaces or dashes) and generic 10+ digit numbers.
const PHONE = /(?<![\w])(?:\+?91[\s-]?|0)?[6-9]\d{4}[\s-]?\d{5}(?![\w])/g;
const LONG_NUMBER = /(?<![\w])\d[\d\s-]{8,}\d(?![\w])/g;
const PINCODE = /(?<![\w])[1-9]\d{2}\s?\d{3}(?![\w])/g;
const ADDRESS_FRAGMENT =
  /\b(?:flat|house|h\.?\s?no|plot|door|apartment|apt|tower|block)\s*(?:no\.?|number|#)?\s*[:\-]?\s*[A-Za-z]?-?\d+[A-Za-z]?(?:[,\s]+[A-Za-z0-9 .'-]{2,40})?/gi;

const RULES: ReadonlyArray<readonly [RegExp, string]> = [
  [EMAIL, "[email]"],
  [URL_LIKE, "[link]"],
  [ADDRESS_FRAGMENT, "[address]"],
  [PHONE, "[phone]"],
  [LONG_NUMBER, "[number]"],
  [PINCODE, "[pincode]"],
];

export function scrubPii(input: string): string {
  let text = input;
  for (const [pattern, replacement] of RULES) {
    text = text.replace(pattern, replacement);
  }
  return text.replace(HANDLE, "$1[handle]");
}

/** True when the text still matches a PII pattern (used by checks and tests). */
export function containsPii(text: string): boolean {
  const fresh = (re: RegExp) =>
    new RegExp(re.source, re.flags.replace("g", ""));
  return [EMAIL, URL_LIKE, PHONE, LONG_NUMBER, ADDRESS_FRAGMENT].some((re) =>
    fresh(re).test(text),
  );
}
