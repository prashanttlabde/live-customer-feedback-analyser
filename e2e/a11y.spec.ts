import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const PAGES = [
  "/",
  "/overview",
  "/insights",
  "/opportunities",
  "/answers",
  "/bias-and-limits",
  "/evidence",
  "/data",
  "/downloads",
  "/checks",
  "/how-it-works",
];

test.describe("accessibility (WCAG 2 A and AA)", () => {
  for (const path of PAGES) {
    test(`${path} has no detectable violations`, async ({ page }) => {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze();
      const summary = results.violations.map(
        (v) =>
          `${v.id}: ${v.nodes.length} node(s), e.g. ${v.nodes[0]?.target.join(" ")}`,
      );
      expect(summary).toEqual([]);
    });
  }
});

test.describe("security headers", () => {
  test("responses carry CSP and hardening headers and pages raise no CSP violations", async ({
    page,
  }) => {
    const violations: string[] = [];
    page.on("console", (msg) => {
      if (/content security policy/i.test(msg.text()))
        violations.push(msg.text());
    });
    const response = await page.goto("/overview");
    const h = response?.headers() ?? {};
    expect(h["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(h["x-content-type-options"]).toBe("nosniff");
    expect(h["x-frame-options"]).toBe("DENY");
    expect(h["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(h["x-powered-by"]).toBeUndefined();
    await page.getByRole("radio", { name: "Classify" }).click();
    await page.waitForLoadState("networkidle");
    expect(violations).toEqual([]);
  });
});
