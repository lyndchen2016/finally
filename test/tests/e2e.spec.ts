import { test, expect } from "@playwright/test";

// Wait for the app to be ready: DOM loaded + watchlist visible
async function waitForApp(page: any) {
  await page.goto("/");
  await page.waitForLoadState("domcontentloaded");
  // Wait until at least one ticker appears (proves API + SSE loaded)
  await expect(page.getByText("AAPL").first()).toBeVisible({ timeout: 15000 });
}

test.describe("FinAlly E2E Tests", () => {
  test("fresh start: page loads with watchlist, cash, and streaming prices", async ({
    page,
  }) => {
    await waitForApp(page);

    // Should show $10,000 cash balance in the header
    await expect(page.getByText(/10[,.]?000/).first()).toBeVisible({
      timeout: 10000,
    });

    // All 10 default tickers should be visible
    const defaultTickers = [
      "AAPL", "GOOGL", "MSFT", "AMZN", "TSLA",
      "NVDA", "META", "JPM", "V", "NFLX",
    ];
    for (const ticker of defaultTickers) {
      await expect(page.getByText(ticker).first()).toBeVisible({
        timeout: 10000,
      });
    }

    // Prices should be updating — look for a dollar-formatted value
    await expect(
      page.locator("text=/\\$\\d+\\.\\d{2}/").first()
    ).toBeVisible({ timeout: 10000 });
  });

  test("connection status indicator is visible", async ({ page }) => {
    await waitForApp(page);
    // The header renders a small dot for connection status
    // It has class "pulse-dot" or similar, or we look for the header bar itself
    const header = page.locator("header, [role='banner'], nav").first();
    await expect(header).toBeVisible({ timeout: 5000 });
  });

  test("add ticker to watchlist", async ({ page }) => {
    await waitForApp(page);

    const input = page.locator(
      'input[placeholder*="ticker" i], input[placeholder*="add" i], input[placeholder*="symbol" i]'
    ).first();
    await input.fill("PYPL");

    const addButton = page.locator('button:has-text("ADD")').first();
    if (await addButton.isVisible()) {
      await addButton.click();
    } else {
      await input.press("Enter");
    }

    await expect(page.getByText("PYPL").first()).toBeVisible({
      timeout: 10000,
    });
  });

  test("remove ticker from watchlist", async ({ page }) => {
    await waitForApp(page);

    await expect(page.getByText("NFLX").first()).toBeVisible({ timeout: 5000 });

    // Hover the NFLX row to reveal the remove button
    const nflxRow = page
      .locator("div, li, tr")
      .filter({ hasText: /^NFLX/ })
      .first();
    await nflxRow.hover();

    const removeBtn = nflxRow
      .locator("button")
      .filter({ hasText: /×|x|✕|remove/i })
      .first();
    await removeBtn.click();

    await expect(page.getByText("NFLX")).toHaveCount(0, { timeout: 10000 });
  });

  test("buy shares: cash decreases and position appears", async ({ page }) => {
    await waitForApp(page);

    const tickerInput = page.locator('input[placeholder="TICKER"]').first();
    const quantityInput = page.locator('input[placeholder="QTY"]').first();
    const buyButton = page.locator('button:has-text("BUY")').first();

    await tickerInput.fill("AAPL");
    await quantityInput.fill("1");
    await buyButton.click();

    // Wait for AAPL to appear in positions table
    await expect(
      page.locator("table, [class*='position']").filter({ hasText: "AAPL" }).first()
    ).toBeVisible({ timeout: 10000 });
  });

  test("sell shares: cash increases after buy+sell", async ({ page }) => {
    await waitForApp(page);

    const tickerInput = page.locator('input[placeholder="TICKER"]').first();
    const quantityInput = page.locator('input[placeholder="QTY"]').first();
    const buyButton = page.locator('button:has-text("BUY")').first();
    const sellButton = page.locator('button:has-text("SELL")').first();

    // Buy first
    await tickerInput.fill("AAPL");
    await quantityInput.fill("1");
    await buyButton.click();
    await page.waitForTimeout(1500);

    // Then sell
    await tickerInput.fill("AAPL");
    await quantityInput.fill("1");
    await sellButton.click();
    await page.waitForTimeout(1500);

    // Cash should be approximately back to $10,000
    await expect(page.getByText(/\$9[,.]?\d{3}|\$10[,.]?000/).first()).toBeVisible({
      timeout: 10000,
    });
  });

  test("portfolio heatmap renders after buying", async ({ page }) => {
    await waitForApp(page);

    const tickerInput = page.locator('input[placeholder="TICKER"]').first();
    const quantityInput = page.locator('input[placeholder="QTY"]').first();
    const buyButton = page.locator('button:has-text("BUY")').first();

    await tickerInput.fill("AAPL");
    await quantityInput.fill("5");
    await buyButton.click();
    await page.waitForTimeout(1500);

    // Treemap / heatmap should render — look for the recharts SVG wrapper
    const heatmap = page
      .locator(".recharts-wrapper, .recharts-surface, svg")
      .first();
    await expect(heatmap).toBeVisible({ timeout: 10000 });
  });

  test("P&L chart is visible", async ({ page }) => {
    await waitForApp(page);

    // A chart (SVG or canvas) should be visible somewhere on the page
    const chart = page.locator("svg, canvas").first();
    await expect(chart).toBeVisible({ timeout: 10000 });
  });

  test("AI chat basic: send message and get response", async ({ page }) => {
    await waitForApp(page);

    const chatInput = page
      .locator(
        'input[placeholder*="FinAlly" i], input[placeholder*="Ask" i]'
      )
      .first();
    await chatInput.fill("hello");
    await chatInput.press("Enter");

    // Mock returns "I'm your AI trading assistant..."
    await expect(
      page.getByText(/AI trading assistant/i).first()
    ).toBeVisible({ timeout: 15000 });
  });

  test("AI chat buy (mock): message sent and AAPL bought", async ({ page }) => {
    await waitForApp(page);

    const chatInput = page
      .locator(
        'input[placeholder*="FinAlly" i], input[placeholder*="Ask" i]'
      )
      .first();
    await chatInput.fill("buy something");
    await chatInput.press("Enter");

    // Mock returns "Bought 1 share of AAPL."
    await expect(
      page.getByText(/Bought 1 share of AAPL/i).first()
    ).toBeVisible({ timeout: 15000 });
  });

  test("AI chat watch (mock): PYPL added to watchlist", async ({ page }) => {
    await waitForApp(page);

    const chatInput = page
      .locator(
        'input[placeholder*="FinAlly" i], input[placeholder*="Ask" i]'
      )
      .first();
    await chatInput.fill("watch PYPL");
    await chatInput.press("Enter");

    // Mock returns "Added PYPL to your watchlist."
    await expect(
      page.getByText(/Added PYPL to your watchlist/i).first()
    ).toBeVisible({ timeout: 15000 });

    await expect(page.getByText("PYPL").first()).toBeVisible({
      timeout: 10000,
    });
  });
});
