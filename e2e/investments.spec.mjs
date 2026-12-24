// Stocks and ETFs in a real account. The stock-prices function itself isn't running here,
// so the last test stands in for it and checks the app's side.
import { expect, test } from "@playwright/test";
import {
  callApi,
  callAsServer,
  fakePrices,
  newEmail,
  signUp,
  tokenOf,
} from "./helpers.mjs";

test.beforeEach(({ page }) => fakePrices(page));

async function addInvestment(page, name, fill = async () => {}) {
  await page.goto("/#/investments/new");
  await page.getByRole("textbox", { name: "Name" }).fill(name);
  await fill();
  await page.getByRole("button", { name: "Add investment" }).click();
  await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();
  return new URL(page.url()).hash.split("/").pop();
}

async function addRecord(page, type, fields) {
  await page.getByRole("button", { name: "Add a record" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("radio", { name: type }).click();
  for (const [label, value] of Object.entries(fields))
    await dialog.getByLabel(label).fill(value);
  await dialog.getByRole("button", { name: "Save" }).click();
  return dialog;
}

async function setPrice(page, button, fields) {
  await page.getByRole("button", { name: button }).click();
  const dialog = page.getByRole("dialog");
  for (const [label, value] of Object.entries(fields))
    await dialog.getByLabel(label).fill(value);
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toHaveCount(0);
}

const value = (page) => page.getByRole("region", { name: "Value and profit" });

test("purchases, a sale and a dividend add up to the profit, and stay saved", async ({
  page,
}) => {
  await signUp(page, newEmail());
  await addInvestment(page, "Test Company");
  await expect(
    await addRecord(page, "Bought", {
      Units: "10",
      "Price of one unit": "100",
      Fees: "5",
    }),
  ).toHaveCount(0);
  await addRecord(page, "Bought", {
    Units: "10",
    "Price of one unit": "120",
    Fees: "5",
  });
  await setPrice(page, "Add the price", { "Price of one unit now": "125" });

  // More than is held can't be sold.
  const dialog = await addRecord(page, "Sold", {
    Units: "21",
    "Price of one unit": "130",
    Fees: "5",
  });
  await expect(dialog.getByRole("alert")).toContainText("more units than you");
  await dialog.getByLabel("Units").fill("5");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toHaveCount(0);
  await addRecord(page, "Dividend", { "Amount before tax": "20" });

  // The plan's example: USD 1,875 held and 330 profit in all, at 3.6725.
  await expect(value(page)).toContainText("AED 6,885.94");
  await expect(value(page)).toContainText("AED 1,211.9");
  await page.reload();
  await expect(value(page)).toContainText("AED 1,211.9");

  await page.goto("/#/app");
  const all = page.getByRole("region", { name: "Everything you own" });
  await expect(all).toContainText("AED 6,885.94");
  await expect(all).toContainText("Stocks");
});

test("another currency uses the exchange rate typed for each day", async ({
  page,
}) => {
  await signUp(page, newEmail());
  await addInvestment(page, "London Test", async () => {
    await page.getByRole("button", { name: /Market/ }).click();
    await page.getByRole("option", { name: "Somewhere else" }).click();
    await page.getByLabel("Currency").fill("gbp");
    await page.getByLabel("Dirhams for 1 GBP").fill("4.6");
  });
  await addRecord(page, "Bought", {
    Units: "10",
    "Price of one unit": "10",
    "Dirhams for 1 GBP": "4.5",
  });
  await setPrice(page, "Add the price", { "Price of one unit now": "10" });
  await expect(value(page)).toContainText("AED 460.00");
  await expect(value(page)).toContainText("AED 450.00");
});

test("an investment can be renamed and deleted", async ({ page }) => {
  await signUp(page, newEmail());
  const id = await addInvestment(page, "Old name");
  await addRecord(page, "Bought", { Units: "1", "Price of one unit": "10" });
  await expect(value(page)).toBeVisible();
  await page.goto(`/#/investments/${id}/edit`);
  await page.getByRole("textbox", { name: "Name" }).fill("New name");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(
    page.getByRole("heading", { name: "New name", level: 1 }),
  ).toBeVisible();
  // Renaming leaves what was recorded alone.
  await expect(value(page)).toContainText("AED 36.73");

  await page.getByRole("button", { name: "Delete investment" }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByText("Add your first investment")).toBeVisible();
});

test("nobody can reach someone else's investments", async ({
  page,
  browser,
}) => {
  await signUp(page, newEmail());
  const id = await addInvestment(page, "Private holding");
  await addRecord(page, "Bought", { Units: "1", "Price of one unit": "10" });
  await expect(value(page)).toBeVisible();
  const owner = await tokenOf(page);

  const elsewhere = await browser.newContext();
  const other = await elsewhere.newPage();
  await fakePrices(other);
  await signUp(other, newEmail());
  const stranger = await tokenOf(other);
  await elsewhere.close();

  for (const path of [
    `/rest/v1/zewar_holdings?id=eq.${id}`,
    `/rest/v1/zewar_holding_entries?holding_id=eq.${id}`,
  ]) {
    const json = async (...args) => (await callApi(path, ...args)).json();
    expect(await json(owner)).toHaveLength(1);
    expect(await json(stranger)).toEqual([]);
    expect(await json(stranger, { method: "DELETE" })).toEqual([]);
    expect((await callApi(path, null)).ok).toBe(false);
    expect(await json(owner)).toHaveLength(1);
  }
});

test("a Twelve Data key turns on automatic US prices", async ({ page }) => {
  await signUp(page, newEmail());
  const id = await addInvestment(page, "Auto Company", () =>
    page.getByLabel("Ticker").fill("auto"),
  );
  await addRecord(page, "Bought", { Units: "2", "Price of one unit": "10" });
  await expect(value(page)).toContainText("No price yet");

  const user = JSON.parse(
    Buffer.from((await tokenOf(page)).split(".")[1], "base64url"),
  ).sub;
  await page.route("**/functions/v1/stock-prices", async (route) => {
    const body = route.request().postDataJSON();
    if (body.key === "wrong-key")
      return route.fulfill({
        status: 400,
        json: { error: "Twelve Data didn't accept that key." },
      });
    if (body.action === "connect") {
      await callAsServer("/rest/v1/zewar_price_keys", "POST", {
        user_id: user,
        twelve_data_key: body.key,
      });
      return route.fulfill({ json: { connected: true } });
    }
    await callAsServer(`/rest/v1/zewar_holdings?id=eq.${id}`, "PATCH", {
      price_e6: 50_000_000,
      price_at: new Date().toISOString(),
      price_source: "twelvedata",
    });
    return route.fulfill({ json: { updated: 1, missing: [], waiting: 0 } });
  });

  await page.goto("/#/settings");
  await page.getByLabel("Twelve Data key").fill("wrong-key");
  await page.getByRole("button", { name: "Turn on" }).click();
  await expect(page.getByText("didn't accept that key")).toBeVisible();
  await page.getByLabel("Twelve Data key").fill("made-up-key");
  await page.getByRole("button", { name: "Turn on" }).click();
  const stop = page.getByRole("button", { name: "Stop and remove my key" });
  await expect(stop).toBeVisible();

  await page.goto(`/#/investments/${id}`);
  await expect(value(page)).toContainText("AED 367.25");
  await expect(value(page)).toContainText("from Twelve Data");

  await page.goto("/#/settings");
  await stop.click();
  await expect(page.getByLabel("Twelve Data key")).toBeVisible();
});

test("a purchase whose units were sold can't be deleted before the sale", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: /demo/i }).click();
  // Two purchases of 10 and a sale of 5: one purchase can go, but not both.
  await page.goto("/#/investments/demo-stock-us");
  const purchases = page.getByRole("button", { name: /^Delete: bought on/ });
  await expect(purchases).toHaveCount(2);
  await purchases.first().click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(purchases).toHaveCount(1);
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  await purchases.click();
  await expect(page.getByText("Delete the sale first")).toBeVisible();
  await expect(purchases).toHaveCount(1);
});

test("a property is recorded, and zakat counts any mix of what's owned", async ({
  page,
}) => {
  await signUp(page, newEmail());
  await page.goto("/#/investments/new");
  await page.getByRole("button", { name: /Kind/ }).click();
  await page.getByRole("option", { name: "Property" }).click();
  await expect(page.getByLabel("Ticker")).toHaveCount(0);
  await page.getByRole("textbox", { name: "Name" }).fill("Test flat");
  await page.getByRole("button", { name: /What it's for/ }).click();
  await page.getByRole("option", { name: "To sell on" }).click();
  await page.getByRole("button", { name: "Add investment" }).click();
  await expect(
    page.getByRole("heading", { name: "Test flat", level: 1 }),
  ).toBeVisible();

  const record = async (type, fields) => {
    await page.getByRole("button", { name: "Add a record" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("radio", { name: type }).click();
    for (const [label, text] of Object.entries(fields))
      await dialog.getByLabel(label).fill(text);
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(dialog).toHaveCount(0);
  };
  await record("Bought", { "Price paid": "400000", "Buying costs": "20000" });
  await record("Cost", { Amount: "30000" });
  await record("Rent", { "Rent received": "12000" });
  await setPrice(page, "Add the value", {
    "What it would sell for today": "500000",
  });
  await expect(value(page)).toContainText("500,000.00");
  await expect(value(page)).toContainText("450,000.00");
  await expect(value(page)).toContainText("62,000.00");

  await addInvestment(page, "Test shares", async () => {
    await page.getByRole("button", { name: /Market/ }).click();
    await page.getByRole("option", { name: /^UAE/ }).click();
  });
  await addRecord(page, "Bought", {
    Units: "1000",
    "Price of one unit": "90",
  });
  await setPrice(page, "Add the price", { "Price of one unit now": "100" });

  await page.goto("/#/zakat");
  const estimate = page.getByRole("region", { name: "Estimate" });
  const property = page.getByRole("checkbox", { name: /Property to sell on/ });
  const stocks = page.getByRole("checkbox", { name: /Stocks and ETFs/ });
  await expect(estimate).toContainText("15,000.00"); // 2.5% of 600,000
  await stocks.uncheck({ force: true });
  await expect(estimate).toContainText("12,500.00");
  await stocks.check({ force: true });
  await property.uncheck({ force: true });
  await expect(estimate).toContainText("2,500.00");
  await page.getByText("25% of their value").click();
  await expect(estimate).toContainText("25,000.00");
  // The choices are remembered.
  await page.reload();
  await expect(property).not.toBeChecked();
  await expect(estimate).toContainText("25,000.00");
});

test("a stock is found by name, and its details and price fill in", async ({
  page,
}) => {
  await signUp(page, newEmail());
  const user = JSON.parse(
    Buffer.from((await tokenOf(page)).split(".")[1], "base64url"),
  ).sub;
  await callAsServer("/rest/v1/zewar_price_keys", "POST", {
    user_id: user,
    twelve_data_key: "made-up-key",
  });
  const asked = [];
  await page.route("**/functions/v1/stock-prices", (route) => {
    const body = route.request().postDataJSON();
    if (body.action !== "quote")
      return route.fulfill({ json: { updated: 0, missing: [], waiting: 0 } });
    asked.push(body.ticker);
    return route.fulfill({
      json: { price: 250_500_000, at: new Date().toISOString() },
    });
  });
  await page.reload();
  await page.goto("/#/investments/new");
  const search = page.getByRole("searchbox", { name: "Find a stock or ETF" });
  const price = page.getByLabel("Price of one unit now");

  // A UAE company fills in too, but its price is typed.
  await search.fill("emaar prop");
  await page.getByRole("button", { name: /Emaar Properties/ }).click();
  await expect(page.getByLabel("Ticker")).toHaveValue("EMAAR");
  await expect(page.getByRole("button", { name: /Market/ })).toContainText(
    "UAE",
  );
  await expect(price).toHaveValue("");

  await search.fill("apple inc");
  await expect(
    page.getByRole("button", { name: /AAPL · Stock · US/ }),
  ).toBeVisible();
  await search.press("Enter");
  await expect(page.getByRole("textbox", { name: "Name" })).toHaveValue(
    "Apple Inc.",
  );
  await expect(page.getByLabel("Ticker")).toHaveValue("AAPL");
  await expect(price).toHaveValue("250.5");
  expect(asked).toEqual(["AAPL"]);
  await page.getByRole("button", { name: "Add investment" }).click();

  // The first purchase starts from that price while its date is today.
  await page.getByRole("button", { name: "Add a record" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Price of one unit")).toHaveValue("250.5");
  await dialog.getByRole("radio", { name: "Sold" }).click();
  await expect(dialog.getByLabel("Price of one unit")).toHaveValue("");
  await dialog.getByRole("radio", { name: "Bought" }).click();
  await dialog.getByLabel("Units").fill("2");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(value(page)).toContainText("AED 1,839.92");
  await expect(value(page)).toContainText("from Twelve Data");
});

test("a stock that isn't in the list can be added by hand", async ({
  page,
}) => {
  await signUp(page, newEmail());
  await page.goto("/#/investments/new");
  const search = page.getByRole("searchbox", { name: "Find a stock or ETF" });
  // Nothing of one picked first is left behind.
  await search.fill("emaar prop");
  await page.getByRole("button", { name: /Emaar Properties/ }).click();
  await page.getByLabel("Price of one unit now").fill("14");
  await search.fill("Zzyzx Private Holding");
  await expect(page.getByText("Nothing in the list matches")).toBeVisible();
  await page.getByRole("button", { name: /^Add .* yourself$/ }).click();
  await expect(page.getByRole("textbox", { name: "Name" })).toHaveValue(
    "Zzyzx Private Holding",
  );
  await expect(page.getByRole("textbox", { name: "Name" })).toBeFocused();
  await expect(page.getByLabel("Ticker")).toHaveValue("");
  await expect(page.getByLabel("Price of one unit now (USD)")).toHaveValue("");
  await page.getByLabel("Price of one unit now").fill("12.5");
  await page.getByRole("button", { name: "Add investment" }).click();
  await addRecord(page, "Bought", { Units: "2", "Price of one unit": "10" });
  await expect(value(page)).toContainText("AED 91.81");
});

test("an investment can be kept out of Sifr", async ({ page }) => {
  await signUp(page, newEmail());
  const count = page.getByRole("checkbox", { name: /^Count in Sifr/ });
  await addInvestment(page, "Private Company", async () => {
    await expect(count).toBeChecked();
    await count.press("Space");
  });
  await page.reload();
  await expect(page.getByText("Not counted in Sifr's Net Worth")).toBeVisible();
  await page.getByRole("link", { name: "Edit" }).click();
  await expect(count).not.toBeChecked();
});
