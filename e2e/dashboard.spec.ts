import { expect, test, type Page } from "@playwright/test";

async function widgetIds(page: Page, scope: string): Promise<string[]> {
  return page
    .locator(`${scope} .dashboard-widget:not([data-floating])`)
    .evaluateAll((elements) => elements.map((element) => element.getAttribute("data-widget-id") ?? ""));
}

async function enterEditMode(page: Page) {
  await page.locator("[data-harness-edit]").click();
  await expect(page.locator(".dashboard-grid--editing").first()).toBeVisible();
}

async function dragBetween(page: Page, sourceSelector: string, targetSelector: string) {
  const source = page.locator(sourceSelector).first();
  const target = page.locator(targetSelector).first();
  const sourceBox = await source.boundingBox();
  const targetBox = await target.boundingBox();
  if (!sourceBox || !targetBox) throw new Error("Unable to measure drag bounds");
  await page.mouse.move(
    sourceBox.x + sourceBox.width / 2,
    sourceBox.y + sourceBox.height / 2,
  );
  await page.mouse.down();
  await page.mouse.move(
    targetBox.x + targetBox.width / 2,
    targetBox.y + targetBox.height / 2,
    { steps: 12 },
  );
}

test("pointer dragging reorders a card in Grid view", async ({ page }) => {
  await page.goto("/");
  await enterEditMode(page);

  await dragBetween(
    page,
    '.dashboard-widget[data-widget-id="balance"]',
    '.dashboard-widget[data-widget-id="needs-attention"]',
  );
  await expect(page.locator(".dashboard-grid-placeholder")).toBeVisible();
  await expect(page.locator(".dashboard-grid-placeholder")).toHaveText("Drop here");
  await page.mouse.up();

  const order = await widgetIds(page, ".dashboard-grid");
  expect(order.slice(0, 4)).toEqual([
    "monthly-spend",
    "needs-attention",
    "balance",
    "recent-activity",
  ]);
});

test("dragging a card moves it to another hybrid section", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 2200 });
  await page.goto("/?view=hybrid");
  await enterEditMode(page);

  const listFrame = page.locator('[data-hybrid-drop-frame="list"]');
  const source = page.locator(
    '[data-hybrid-section="grid"] .dashboard-widget[data-widget-id="balance"]',
  );
  const sourceBox = await source.boundingBox();
  const targetBox = await listFrame.boundingBox();
  if (!sourceBox || !targetBox) throw new Error("Unable to measure hybrid drag bounds");
  await page.mouse.move(sourceBox.x + sourceBox.width / 2, sourceBox.y + sourceBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(
    targetBox.x + targetBox.width / 2,
    targetBox.y + 24,
    { steps: 12 },
  );
  await expect(
    page.locator('[data-hybrid-section="list"] .dashboard-grid-placeholder'),
  ).toBeVisible();
  const currentListBox = await listFrame.boundingBox();
  if (!currentListBox) throw new Error("Unable to re-measure hybrid target bounds");
  await page.mouse.move(
    currentListBox.x + currentListBox.width / 2,
    currentListBox.y + 24,
    { steps: 4 },
  );
  await page.mouse.up();

  expect((await widgetIds(page, '[data-hybrid-section="list"]'))[0]).toBe("balance");
  expect(await widgetIds(page, '[data-hybrid-section="grid"]')).not.toContain("balance");
});

test("dragging a card into an empty hybrid section shows a drop target and moves it", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 2200 });
  await page.goto("/?view=hybrid&emptyList=1");
  await enterEditMode(page);

  const listSection = page.locator('[data-hybrid-section="list"]');
  await expect(listSection.locator(".dashboard-hybrid__empty")).toBeVisible();
  await expect(listSection.locator('[data-hybrid-drop-frame="list"]')).toBeVisible();

  const source = page.locator(
    '[data-hybrid-section="grid"] .dashboard-widget[data-widget-id="balance"]',
  );
  const sourceBox = await source.boundingBox();
  const targetBox = await listSection
    .locator('[data-hybrid-drop-frame="list"]')
    .boundingBox();
  if (!sourceBox || !targetBox) throw new Error("Unable to measure empty-section bounds");
  await page.mouse.move(sourceBox.x + sourceBox.width / 2, sourceBox.y + sourceBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(
    targetBox.x + targetBox.width / 2,
    targetBox.y + targetBox.height / 2,
    { steps: 12 },
  );
  await expect(listSection.locator(".dashboard-grid-placeholder")).toBeVisible();
  await expect(listSection.locator(".dashboard-hybrid__empty")).toHaveCount(0);
  await page.mouse.up();

  expect(await widgetIds(page, '[data-hybrid-section="list"]')).toEqual(["balance"]);
  expect((await widgetIds(page, '[data-hybrid-section="grid"]')).length).toBe(14);
});

test("moving a card with the library segmented control updates the hybrid section", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 2200 });
  await page.goto("/?view=hybrid");
  await enterEditMode(page);
  await page.locator("[data-harness-library]").click();

  const segment = page.locator(
    '[data-library-widget-id="storage-usage"] [data-library-section-option="list"]',
  );
  await expect(segment).toHaveAttribute("aria-pressed", "false");
  await segment.click();
  await expect(segment).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.locator('[data-library-widget-id="storage-usage"] [data-library-section-option="grid"]'),
  ).toHaveAttribute("aria-label", "Move Storage usage to grid section");

  await page.getByRole("button", { name: "Done", exact: true }).click();
  expect(await widgetIds(page, '[data-hybrid-section="list"]')).toContain("storage-usage");
  expect(await widgetIds(page, '[data-hybrid-section="grid"]')).not.toContain("storage-usage");
});

test("cancelling a cross-section drag restores the original section order", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 2200 });
  await page.goto("/?view=hybrid");
  await enterEditMode(page);

  const originalGrid = await widgetIds(page, '[data-hybrid-section="grid"]');
  const originalList = await widgetIds(page, '[data-hybrid-section="list"]');
  const source = page.locator(
    '[data-hybrid-section="grid"] .dashboard-widget[data-widget-id="balance"]',
  );
  const targetBox = await page
    .locator('[data-hybrid-drop-frame="list"]')
    .boundingBox();
  const sourceBox = await source.boundingBox();
  if (!sourceBox || !targetBox) throw new Error("Unable to measure cancel drag bounds");
  await page.mouse.move(sourceBox.x + sourceBox.width / 2, sourceBox.y + sourceBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(targetBox.x + targetBox.width / 2, targetBox.y + 120, { steps: 12 });
  await expect(
    page.locator('[data-hybrid-section="list"] .dashboard-grid-placeholder'),
  ).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(page.locator(".dashboard-grid-placeholder")).toHaveCount(0);
  await page.mouse.up();

  expect(await widgetIds(page, '[data-hybrid-section="grid"]')).toEqual(originalGrid);
  expect(await widgetIds(page, '[data-hybrid-section="list"]')).toEqual(originalList);
});

test("cancels a hybrid drag on pointercancel without moving the card", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 2200 });
  await page.goto("/?view=hybrid");
  await enterEditMode(page);
  const originalGrid = await widgetIds(page, '[data-hybrid-section="grid"]');
  const originalList = await widgetIds(page, '[data-hybrid-section="list"]');

  await dragBetween(
    page,
    '[data-hybrid-section="grid"] .dashboard-widget[data-widget-id="balance"]',
    '[data-hybrid-drop-frame="list"]',
  );
  await expect(
    page.locator('[data-hybrid-section="list"] .dashboard-grid-placeholder'),
  ).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event("pointercancel")));
  await expect(page.locator(".dashboard-grid-placeholder")).toHaveCount(0);
  await page.mouse.up();

  expect(await widgetIds(page, '[data-hybrid-section="grid"]')).toEqual(originalGrid);
  expect(await widgetIds(page, '[data-hybrid-section="list"]')).toEqual(originalList);
});

test("filters by status and applies bulk visibility from the widget library", async ({ page }) => {
  await page.goto("/?view=hybrid");
  await enterEditMode(page);
  await page.locator("[data-harness-library]").click();

  const hiddenFilter = page.locator("[data-library-status-filter='hidden']");
  await expect(hiddenFilter.locator("[data-library-status-count='hidden']")).toHaveText("10");
  await hiddenFilter.click();
  await expect(page.locator("[data-library-widget-id]")).toHaveCount(10);

  const showAll = page.locator("[data-library-bulk='show']");
  await expect(showAll.locator(".widget-library__bulk-count")).toHaveText("10");
  await showAll.click();
  await expect(hiddenFilter.locator("[data-library-status-count='hidden']")).toHaveText("0");
  await expect(page.locator(".widget-library__empty-title")).toHaveText(
    "No widgets match your filters",
  );
  await page.locator("[data-library-status-filter='shown']").click();
  await expect(
    page.locator("[data-library-widget-id='storage-usage'] .widget-library__status"),
  ).toHaveText("Shown");

  await page.getByRole("button", { name: "Done", exact: true }).click();
});

test("opens settings and features a selected goal", async ({ page }) => {
  await page.goto("/");
  await enterEditMode(page);
  await page.getByRole("button", { name: "Widget settings for Goal progress" }).click();
  await expect(page.locator("[data-settings-goal-select]")).toBeVisible();
  await page.locator("[data-settings-goal-select]").selectOption("goal-2");
  await page.locator("[data-settings-apply]").click();

  await expect(page.locator('[data-widget-id="budget-goal"]')).toContainText("Rainy day");
  await expect(page.locator('[data-widget-id="budget-goal"]')).not.toContainText("Holiday fund");
});

test("renders proper list rows in the hybrid List section and expands details", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 2200 });
  await page.goto("/?view=hybrid");

  const recentRow = page.locator(
    '[data-hybrid-section="list"] [data-widget-id="recent-activity"]',
  );
  const toggle = recentRow.locator(".dashboard-list-item__toggle");
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(recentRow.locator(".dashboard-list-item__details")).toHaveCount(0);

  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(recentRow.locator(".dashboard-list-item__details")).toContainText("Travel");
  const expandedBox = await recentRow.locator(".dashboard-list-item").boundingBox();
  expect(expandedBox?.height ?? 0).toBeGreaterThan(144);
});

test("auto-scrolls while dragging near the viewport edge and stops on cancel", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 600 });
  await page.goto("/");
  await enterEditMode(page);

  const source = page.locator('.dashboard-widget[data-widget-id="balance"]');
  const sourceBox = await source.boundingBox();
  if (!sourceBox) throw new Error("Unable to measure auto-scroll source bounds");
  await page.mouse.move(
    sourceBox.x + sourceBox.width / 2,
    sourceBox.y + sourceBox.height / 2,
  );
  await page.mouse.down();
  await page.mouse.move(640, 595, { steps: 8 });

  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  await expect(page.locator("body")).toHaveClass(/dashboard-dragging/);
  await page.keyboard.press("Escape");
  await expect(page.locator(".dashboard-grid-placeholder")).toHaveCount(0);
  await expect(page.locator("body")).not.toHaveClass(/dashboard-dragging/);

  const scrollAfterCancel = await page.evaluate(() => window.scrollY);
  await page.waitForTimeout(150);
  expect(await page.evaluate(() => window.scrollY)).toBe(scrollAfterCancel);
  await page.mouse.up();
});

test("renders proper list rows in List view and expands details", async ({ page }) => {
  await page.goto("/?view=list");

  await expect(page.locator(".dashboard-list-item")).toHaveCount(5);
  await expect(page.locator('[data-widget-id="balance"] .dashboard-list-item')).toHaveClass(
    /dashboard-list-item--compact/,
  );
  await expect(
    page.locator('[data-widget-id="recent-activity"] .dashboard-list-item'),
  ).toHaveClass(/dashboard-list-item--large/);
  await expect(page.locator(".dashboard-list-item__details")).toHaveCount(0);

  const toggle = page.locator(
    '[data-widget-id="recent-activity"] .dashboard-list-item__toggle',
  );
  await expect(toggle).toHaveAttribute("aria-label", "Expand Recent activity details");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(
    page.locator('[data-widget-id="recent-activity"] .dashboard-list-item__details'),
  ).toContainText("Travel");

  await enterEditMode(page);
  await expect(page.locator(".dashboard-list-item")).toHaveCount(15);
  await expect(page.locator(".dashboard-list-item__details")).toHaveCount(0);
  await expect(page.locator(".dashboard-list-item__toggle")).toHaveCount(0);
});

test("pointer dragging reorders list rows with mixed heights", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 1200 });
  await page.goto("/?view=list");
  await enterEditMode(page);

  const source = page.locator('.dashboard-widget[data-widget-id="balance"]');
  const target = page.locator('.dashboard-widget[data-widget-id="needs-attention"]');
  const sourceBox = await source.boundingBox();
  const targetBox = await target.boundingBox();
  if (!sourceBox || !targetBox) throw new Error("Unable to measure list reorder bounds");
  await page.mouse.move(sourceBox.x + sourceBox.width / 2, sourceBox.y + sourceBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(
    targetBox.x + targetBox.width / 2,
    targetBox.y + targetBox.height * 0.75,
    { steps: 10 },
  );
  await expect(page.locator(".dashboard-grid-placeholder")).toBeVisible();
  await page.mouse.up();

  const order = await widgetIds(page, ".dashboard-grid");
  expect(order.slice(0, 4)).toEqual([
    "monthly-spend",
    "needs-attention",
    "balance",
    "recent-activity",
  ]);
});

test("keeps all list row content within fixed heights on desktop and narrow touch layouts", async ({
  browser,
}) => {
  const layouts = [
    { viewport: { width: 1280, height: 1200 }, hasTouch: false },
    { viewport: { width: 320, height: 800 }, hasTouch: true },
  ];
  for (const layout of layouts) {
    const context = await browser.newContext({
      ...layout,
      baseURL: "http://127.0.0.1:4174",
    });
    const page = await context.newPage();
    await page.goto("/?view=list");
    await enterEditMode(page);
    const overflows = await page.locator(".dashboard-list-item").evaluateAll((elements) =>
      elements
        .map((element) => ({
          title:
            element.querySelector(".dashboard-list-item__title")?.textContent?.trim() ?? "",
          overflow: element.scrollHeight - element.clientHeight,
        }))
        .filter((item) => item.overflow > 1),
    );
    expect(overflows).toEqual([]);
    await context.close();
  }
});

test("auto-scrolls and updates the hybrid placeholder during a Hybrid drag", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 600 });
  await page.goto("/?view=hybrid");
  await enterEditMode(page);

  const source = page.locator(
    '[data-hybrid-section="grid"] .dashboard-widget[data-widget-id="balance"]',
  );
  const sourceBox = await source.boundingBox();
  if (!sourceBox) throw new Error("Unable to measure hybrid auto-scroll bounds");
  await page.mouse.move(
    sourceBox.x + sourceBox.width / 2,
    sourceBox.y + sourceBox.height / 2,
  );
  await page.mouse.down();
  await page.mouse.move(640, 595, { steps: 8 });

  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  await expect(
    page.locator('[data-hybrid-section="grid"] .dashboard-grid-placeholder'),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator(".dashboard-grid-placeholder")).toHaveCount(0);
  await expect(page.locator("body")).not.toHaveClass(/dashboard-dragging/);
  await page.mouse.up();
});
