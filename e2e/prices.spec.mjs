// Prices in the demo when the live sources fail, with the stored copy in a real Supabase.
import { expect, test } from "@playwright/test";
import { breakPrices, storeGoldPrice } from "./helpers.mjs";

async function openDemo(page) {
  await page.goto("/");
  await page.getByRole("button", { name: /demo/i }).click();
  return page.getByRole("region", { name: "Today's rates" });
}

test("the second source takes over when the first is down", async ({
  page,
}) => {
  await breakPrices(page, { XAU: 3500, XAG: 40, XPT: 1300, XPD: 900 });
  const rates = await openDemo(page);
  await expect(rates).toContainText("Live prices from gold-api.com");
  // 24K is 999 fine: USD 3,500/oz is AED 413.26/g, times 0.999.
  await expect(rates).toContainText("AED 412.85");
});

test("a first-time visitor sees the stored price when every source is down", async ({
  page,
}) => {
  await storeGoldPrice(41000, 30);
  await breakPrices(page);
  const rates = await openDemo(page);
  await expect(rates).toContainText("AED 409.59");
  await expect(rates).toContainText("Prices from gold-api.com, updated 30 min");
  await expect(rates).toContainText("these are the last known ones");
});
