import { expect, test } from "@playwright/test";

// The spec's targets: input answered within 100 ms, and a cached chart within
// 500 ms from Enter to paint, on at least 19 of 20 warm runs. Timed inside the
// page, and until the frame after the chart's canvas exists.
test("speed targets on a warm cache", async ({ page }) => {
  await page.goto("/s/MSFT/price?range=3m");
  await expect(page.getByRole("img", { name: /MSFT closing/ })).toBeVisible();

  const runs = await page.evaluate(async () => {
    const input = document.querySelector<HTMLInputElement>("[aria-label=Command]")!;
    const setValue = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    )!.set!;
    const frame = () => new Promise(requestAnimationFrame);
    const times: { response: number; chart: number }[] = [];
    // The first pair fills the cache and is thrown away.
    for (let run = 0; run < 22; run++) {
      const symbol = run % 2 === 0 ? "AAPL" : "MSFT";
      setValue.call(input, `${symbol} GP 3M`);
      input.dispatchEvent(new Event("input", { bubbles: true }));
      await frame();
      const start = performance.now();
      input.form!.requestSubmit();
      while (document.querySelector("main h2")?.textContent !== symbol) await frame();
      const response = performance.now() - start;
      while (!document.querySelector(`[role=img][aria-label^=${symbol}] canvas`)) {
        await frame();
      }
      await frame();
      await frame();
      times.push({ response, chart: performance.now() - start });
    }
    return times.slice(2);
  });

  const sorted = (key: "response" | "chart") =>
    runs.map((run) => run[key]).sort((a, b) => a - b);
  const report = (key: "response" | "chart") => {
    const times = sorted(key);
    return `${key}: median ${times[10]!.toFixed(0)} ms, 19th of 20 ${times[18]!.toFixed(0)} ms, slowest ${times[19]!.toFixed(0)} ms`;
  };
  console.log(`${report("response")}\n${report("chart")}`);
  expect(sorted("response")[18]).toBeLessThan(100);
  expect(sorted("chart")[18]).toBeLessThan(500);
});
