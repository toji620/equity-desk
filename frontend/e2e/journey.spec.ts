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
  await expect(page.getByRole("button", { name: "2026-04-30 8-K, 10-Q" })).toBeVisible();
  // The gold dot itself, since a click anywhere on its day would also work.
  await expect
    .poll(() =>
      chart.locator("canvas").evaluateAll((canvases) =>
        (canvases as HTMLCanvasElement[]).some((canvas) => {
          const { width, height } = canvas;
          if (!width || !height) return false;
          const { data } = canvas.getContext("2d")!.getImageData(0, 0, width, height);
          for (let i = 0; i < data.length; i += 4) {
            if (data[i] === 255 && data[i + 1] === 196 && data[i + 2] === 107) return true;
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

test("pointing at a filing marks the chart and fills the inspector", async ({ page }) => {
  await page.goto("/s/AAPL/price?range=1y");
  const lane = page.getByRole("button", { name: "2026-02-05 10-K" });
  await lane.hover();
  await expect(page.getByRole("heading", { name: "Filed on 2026-02-05" })).toBeVisible();
  const line = page.locator(".event-line");
  await expect(line).toBeVisible();
  // The line, the lane and the session share one position.
  const centre = async (target: typeof lane) => {
    const box = (await target.boundingBox())!;
    return box.x + box.width / 2;
  };
  await expect
    .poll(async () => Math.abs((await centre(line)) - (await centre(lane))))
    .toBeLessThan(1.5);

  // Pinning in a short range brings an older filing into view.
  await page.getByRole("button", { name: "1M" }).click();
  await expect(line).toBeHidden();
  await page.getByRole("button", { name: /10-K Annual report 2026-02-05/ }).click();
  await expect(line).toBeVisible();
  await page.getByRole("button", { name: "Reset view" }).click();
  await expect(page.getByRole("button", { name: "Reset view" })).toBeHidden();
});

test("the chart can be read and pinned from the keyboard", async ({ page }) => {
  await page.goto("/s/AAPL/price?range=3m");
  await expect(page.getByRole("button", { name: "2026-04-30 8-K, 10-Q" })).toBeVisible();
  await page.getByRole("group", { name: /^Price chart/ }).focus();
  await page.keyboard.press("Home");
  const tooltip = page.locator(".tooltip");
  await expect(tooltip).toContainText("Mon 30 Mar 2026");
  for (let press = 0; press < 40; press++) {
    if ((await tooltip.textContent())?.includes("filed")) break;
    await page.keyboard.press("ArrowRight");
  }
  await expect(tooltip).toContainText("Thu 30 Apr 2026");
  await page.keyboard.press("Enter");
  await page.keyboard.press("End");
  await expect(page.getByRole("heading", { name: "Filed on 2026-04-30" })).toBeVisible();
});

test("the time axis has the same labels however a range is reached", async ({ page }) => {
  // The library caches labels, so a year's would otherwise stay in a shorter range.
  const axis = async () => {
    await expect(page.getByRole("button", { name: "2026-04-30 8-K, 10-Q" })).toBeVisible();
    return page.locator(".chart tr:last-child canvas").first().evaluate((canvas) =>
      (canvas as HTMLCanvasElement).toDataURL(),
    );
  };
  await page.goto("/s/AAPL/price?range=3m");
  await page.waitForTimeout(500);
  const direct = await axis();
  await page.goto("/s/AAPL/price?range=1y");
  await page.waitForTimeout(500);
  expect(await axis()).not.toBe(direct);
  await page.getByRole("button", { name: "3M" }).click();
  await expect.poll(axis).toBe(direct);
});
