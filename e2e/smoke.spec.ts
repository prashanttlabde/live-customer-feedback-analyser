import { expect, test } from "@playwright/test";

test.describe("landing", () => {
  test("has exactly one call to action linking to /overview and no composer", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const main = page.getByRole("main");
    await expect(main.getByRole("link")).toHaveCount(1);
    await expect(main.getByRole("link")).toHaveAttribute("href", "/overview");
    await expect(page.getByRole("button")).toHaveCount(0);
    await expect(page.getByRole("textbox")).toHaveCount(0);
    await expect(page.getByText("Download data")).toHaveCount(0);
  });

  test("call to action is centred", async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.goto("/");
    const box = await page.getByRole("main").getByRole("link").boundingBox();
    expect(box).not.toBeNull();
    const centre = (box?.x ?? 0) + (box?.width ?? 0) / 2;
    expect(Math.abs(centre - 960)).toBeLessThan(2);
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(64);
  });
});

test.describe("viewer mode", () => {
  test("mutating routes return 403 and admin controls are absent", async ({
    page,
    request,
  }) => {
    const res = await request.post("/api/admin/import");
    expect(res.status()).toBe(403);
    await page.goto("/overview");
    await expect(
      page.getByText(
        "Viewer mode: results are loaded from the database and run buttons are hidden",
      ),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: /run checks|re-scrub|approve|import/i }),
    ).toHaveCount(0);
    await expect(
      page.getByRole("link", { name: /golden set|approve and publish/i }),
    ).toHaveCount(0);
  });

  test("admin pages are not available", async ({ page }) => {
    await page.goto("/admin/run");
    await expect(page.getByText("Page not found")).toBeVisible();
  });
});

test.describe("overview composer", () => {
  test("Ask renders an answer card with quotes, source chips and item ids", async ({
    page,
  }) => {
    await page.route("**/api/ask", (route) =>
      route.fulfill({
        json: {
          answer: "Support access came up in 2 of 3 posts [E1][E2].",
          sufficient: true,
          confidence: "low",
          limitations: "Small sample.",
          themes: [
            { code: "T03", label: "Support and resolution access", count: 2 },
          ],
          evidence: [
            {
              label: "E1",
              itemId: "11111111-aaaa-bbbb-cccc-000000000000",
              source: "Apple",
              publicUrl: null,
              quote: "no contact number",
            },
            {
              label: "E2",
              itemId: "22222222-aaaa-bbbb-cccc-000000000000",
              source: "Play",
              publicUrl: null,
              quote: "support unreachable",
            },
          ],
        },
      }),
    );
    await page.goto("/overview");
    await page
      .getByRole("textbox", { name: "Question" })
      .fill("Why do customers not book again?");
    await page.getByRole("button", { name: "Ask" }).first().click();
    const card = page.getByRole("article", { name: "Answer" });
    await expect(card).toContainText("Support access came up");
    await expect(card).toContainText("no contact number");
    await expect(card).toContainText("item 11111111");
    await expect(card).toContainText("Confidence: low");
  });

  test("Classify shows fired themes and says nothing is saved", async ({
    page,
  }) => {
    await page.route("**/api/classify", (route) =>
      route.fulfill({
        json: {
          classification: {
            category: "ac",
            repeat_signal: "switched_away",
            journey_stage: "post_service",
            sentiment: -1,
            confidence: 4,
            evidence_quote: "I will just call my local mechanic",
            evidence_quote_en: null,
            reasoning: "Prefers a local provider.",
            alternatives_used: ["local_provider"],
            unmet_need: null,
          },
          firedThemes: [
            {
              code: "T08",
              label: "Leakage to direct contact and local options",
            },
          ],
          note: "Nothing was saved.",
        },
      }),
    );
    await page.goto("/overview");
    await page.getByRole("radio", { name: "Classify" }).click();
    await expect(page.getByPlaceholder(/Paste a public review/)).toBeVisible();
    await expect(
      page.getByText(/Do not paste personal information/),
    ).toBeVisible();
    await page
      .getByLabel("Text to classify")
      .fill(
        "The technician was fine but I will just call my local mechanic next time.",
      );
    await page.getByRole("button", { name: "Classify" }).last().click();
    const card = page.getByRole("article", { name: "Classification result" });
    await expect(card).toContainText("T08");
    await expect(card).toContainText("Nothing was saved");
  });
});

test.describe("data pages", () => {
  test("downloads and data explorer load without admin controls", async ({
    page,
  }) => {
    await page.goto("/downloads");
    await expect(
      page.getByRole("heading", { name: "Download data", level: 1 }),
    ).toBeVisible();
    await page.goto("/data");
    await expect(
      page.getByRole("heading", { name: "Data explorer", level: 1 }),
    ).toBeVisible();
  });
});

test.describe("workspace pages", () => {
  const pages: [string, string][] = [
    ["/insights", "Insights"],
    ["/opportunities", "Opportunities"],
    ["/answers", "Answers to Q1-Q8"],
    ["/bias-and-limits", "Bias and limits"],
    ["/evidence", "Evidence"],
    ["/checks", "Checks"],
    ["/journey", "Journey"],
    ["/how-it-works", "How it works"],
  ];
  for (const [path, title] of pages) {
    test(`${path} loads without admin controls`, async ({ page }) => {
      await page.goto(path);
      await expect(
        page.getByRole("heading", { name: title, level: 1 }),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: /approve|re-scrub|run checks/i }),
      ).toHaveCount(0);
    });
  }

  test("bias page always shows the silent non-returner banner", async ({
    page,
  }) => {
    await page.goto("/bias-and-limits");
    await expect(
      page.getByText("Public data cannot see silent non-returners."),
    ).toBeVisible();
  });
});

test.describe("mobile navigation", () => {
  test.use({ viewport: { width: 360, height: 800 } });

  test("the sidebar is a drawer opened from the menu button and closed with Escape", async ({
    page,
  }) => {
    await page.goto("/overview");
    const nav = page.getByRole("navigation", { name: "Workspace" });
    await expect(nav).not.toBeInViewport();
    await page.getByRole("button", { name: "Menu", exact: true }).click();
    await expect(nav).toBeInViewport();
    await expect(
      nav.getByRole("link", { name: "Download data" }),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(nav).not.toBeInViewport();
  });
});
