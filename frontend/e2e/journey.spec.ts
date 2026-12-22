import { expect, test } from "@playwright/test";

test("the demo journey, using only the keyboard", async ({ page }) => {
  const outside: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).hostname !== "127.0.0.1") outside.push(request.url());
  });
  await page.goto("/");

  // Chart
  await page.keyboard.press("/");
  await page.keyboard.type("aapl gp 3m");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL("/s/AAPL/price?range=3m");
  await expect(page.getByText("+$10.00 (+5.00%)")).toBeVisible();
  const chart = page.getByRole("img", { name: /AAPL closing prices/ });
  await expect(chart.locator("canvas").first()).toBeVisible();

  // Filing details from the keyboard
  const date = page.getByRole("button", { name: "2026-04-30 8-K, 10-Q" });
  await date.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Filed on 2026-04-30" })).toBeVisible();

  // Filing list and income statement
  await page.keyboard.press("/");
  await page.keyboard.type("AAPL FIL");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("cell", { name: "2026-06-13" })).toBeVisible();
  await page.keyboard.press("/");
  await page.keyboard.type("NVDA FA");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("row", { name: /Net sales USD 30,000,000,000/ })).toBeVisible();

  // Watchlist, across a reload
  await page.keyboard.press("/");
  await page.keyboard.type("WATCH");
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Remove AMD" }).press("Enter");
  await expect(page.getByRole("button", { name: "Add AMD" })).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "Add AMD" }).press("Enter");
  await expect(page.getByRole("button", { name: "Remove AMD" })).toBeVisible();

  expect(outside).toEqual([]);
});

test("clicking a gold marker opens its filings", async ({ page }) => {
  await page.goto("/s/AAPL/price?range=1m");
  const chart = page.getByRole("img", { name: /AAPL closing prices/ });
  await expect(chart.locator("canvas").first()).toBeVisible();
  await page.goto("/s/AAPL/price?range=3m");
  await expect(page.getByText("2026-04-30 8-K, 10-Q")).toBeVisible();
  // The gold dot itself, since a click anywhere on its day would also work.
  await expect
    .poll(() =>
      chart.locator("canvas").evaluateAll((canvases) =>
        (canvases as HTMLCanvasElement[]).some((canvas) => {
          const { width, height } = canvas;
          if (!width || !height) return false;
          const { data } = canvas.getContext("2d")!.getImageData(0, 0, width, height);
          for (let i = 0; i < data.length; i += 4) {
            if (data[i] === 240 && data[i + 1] === 193 && data[i + 2] === 75) return true;
          }
          return false;
        }),
      ),
    )
    .toBe(true);

  // 30 April is session 24 of 67, so scan the area where it is drawn.
  const box = (await chart.boundingBox())!;
  const details = page.getByRole("heading", { name: "Filed on 2026-04-30" });
  for (let x = 0.3; x < 0.4 && !(await details.isVisible()); x += 0.005) {
    await page.mouse.click(box.x + box.width * x, box.y + box.height / 2);
  }
  await expect(details).toBeVisible();
});

test("the chart, ticker, range and source fit at 1280 by 800", async ({ page }) => {
  await page.goto("/s/AAPL/price?range=1y");
  for (const target of [
    page.getByRole("heading", { name: "AAPL" }),
    page.getByRole("button", { name: "1Y" }),
    page.getByRole("img", { name: /AAPL closing prices/ }),
    page.getByText(/Source: demo data/),
  ]) {
    await expect(target).toBeInViewport({ ratio: 1 });
  }
});

test("at phone width the watchlist is a drawer", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const drawer = page.getByRole("navigation", { name: "Watchlist" });
  const button = page.getByRole("button", { name: "Watchlist" });
  await expect(drawer).toBeHidden();
  await button.click();
  await expect(drawer).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(drawer).toBeHidden();
  await expect(button).toBeFocused();
  await button.click();
  await drawer.getByRole("button", { name: /^MSFT/ }).click();
  await expect(drawer).toBeHidden();
  await expect(button).toBeFocused();
  await expect(page.getByRole("heading", { name: "MSFT" })).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});
