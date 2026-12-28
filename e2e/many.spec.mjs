// Adding many records at once, from a paste or a CSV file.
import { expect, test } from "@playwright/test";
import { fakePrices, newEmail, signUp } from "./helpers.mjs";

test.beforeEach(({ page }) => fakePrices(page));

const box = (page) => page.getByLabel("Paste your rows");

const thirty = [
  "Name\tType\tMetal\tPurity\tWeight (g)\tDate\tShop\tTotal paid",
  ...Array.from(
    { length: 30 },
    (_, i) =>
      `Test bangle ${i + 1}\tBangle\tGold\t22K\t${i + 5}.5\t${(i % 28) + 1}/03/2025\tTest shop\t"1,${100 + i}.50"`,
  ),
].join("\n");

test("thirty pasted pieces are saved, and pasting them again adds none", async ({
  page,
}) => {
  await signUp(page, newEmail());
  await page.goto("/#/pieces");
  await page.getByRole("link", { name: "Add many" }).click();
  await box(page).fill(thirty);
  await expect(page.getByText("30 rows read.")).toBeVisible();
  await page.getByRole("button", { name: "Add 30 pieces" }).click();
  await expect(page.getByText("Added 30 pieces.")).toBeVisible();

  await box(page).fill(thirty);
  await expect(page.getByText("30 left out.")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Add 0 pieces" }),
  ).toBeDisabled();

  await page.goto("/#/pieces");
  await page.reload();
  await expect(page.locator(".piece-list > li")).toHaveCount(30);
  await page.getByRole("link", { name: /Test bangle 30/ }).click();
  await expect(page.getByText("AED 1,129.50").first()).toBeVisible();
});

test("a wrong row stops the save until it's fixed or left out", async ({
  page,
}) => {
  await signUp(page, newEmail());
  await page.goto("/#/pieces/many");
  await page.locator('input[type="file"]').setInputFiles({
    name: "gold.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      'Name,Purity,Weight,Paid,Worth now\nTest ring,18K,3.2,900,1000\nTest chain,18K,"4,5",800,900\n,22K,5,1,1\n',
    ),
  });
  await expect(page.getByText(/2 need fixing/)).toBeVisible();
  await expect(page.getByText(/Not used: Worth now/)).toBeVisible();
  await expect(page.getByRole("button", { name: /^Add 3/ })).toBeDisabled();

  await page.getByRole("button", { name: "Edit row 3" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Metal weight").fill("4.5");
  await dialog.getByRole("button", { name: "Update row" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText(/1 needs fixing/)).toBeVisible();
  await page
    .getByRole("button", { name: "Leave out the 1 row to fix" })
    .click();
  await page.getByRole("button", { name: "Add 2 pieces" }).click();
  await expect(page.getByText("1 row was left out: Row 4.")).toBeVisible();
  await page.getByRole("link", { name: "See your pieces" }).click();
  await expect(page.locator(".piece-list > li")).toHaveCount(2);
});

test("columns can be named by hand when the rows have no headings", async ({
  page,
}) => {
  await signUp(page, newEmail());
  await page.goto("/#/pieces/many");
  await box(page).fill("Test ring\t22K\t5\nTest chain\t18K\t7");
  for (const [column, field] of [
    ["Column 1", "Name"],
    ["Column 2", "Purity"],
    ["Column 3", "Metal weight"],
  ]) {
    await page.getByRole("button", { name: new RegExp(column) }).click();
    await page
      .getByRole("listbox", { name: column })
      .getByRole("option", { name: field, exact: true })
      .click();
  }
  await page.getByRole("button", { name: "Add 2 pieces" }).click();
  await expect(page.getByText("Added 2 pieces.")).toBeVisible();
});

test("a save that fails part-way can be finished without repeats", async ({
  page,
}) => {
  await signUp(page, newEmail());
  await page.goto("/#/pieces/many");
  await box(page).fill(thirty);
  let writes = 0;
  await page.route("**/rest/v1/zewar_pieces*", (route) =>
    route.request().method() === "POST" && ++writes > 9
      ? route.abort()
      : route.continue(),
  );
  await page.getByRole("button", { name: "Add 30 pieces" }).click();
  await expect(page.getByText("Not everything could be saved")).toBeVisible();
  await expect(page.getByText("Added", { exact: true })).toHaveCount(9);
  await page.unroute("**/rest/v1/zewar_pieces*");
  await page.getByRole("button", { name: "Add 21 pieces" }).click();
  await expect(page.getByText("Added 21 pieces.")).toBeVisible();
  await page.goto("/#/pieces");
  await expect(page.locator(".piece-list > li")).toHaveCount(30);
});

test("pasted trades become investments with the right profit", async ({
  page,
}) => {
  await signUp(page, newEmail());
  await page.goto("/#/investments");
  await page.getByRole("link", { name: "Add many" }).click();
  await box(page).fill(
    [
      "Symbol\tAction\tTrade date\tQuantity\tPrice\tAmount\tCommission",
      "AAPL\tBuy\t13/01/2025\t10\t100\t\t5",
      "AAPL\tBuy\t14/02/2025\t10\t120\t\t5",
      "AAPL\tSell\t15/03/2025\t25\t130\t\t5",
      "AAPL\tDividend\t16/04/2025\t\t\t20\t",
      "EMAAR\tBuy\t17/04/2025\t100\t12.5\t\t",
      "FAB\tBuy\t17/04/2025\t100\t14\t\t",
    ].join("\n"),
  );
  await expect(page.getByText(/more units than you held/)).toBeVisible();
  await page.getByRole("button", { name: "Edit row 4" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Units").fill("5");
  await dialog.getByRole("button", { name: "Update row" }).click();
  await expect(dialog).toHaveCount(0);
  // This ticker is on two markets, and there's no column yet to say which.
  await page.getByRole("button", { name: "Edit row 7" }).click();
  await dialog.getByLabel("Market").fill("Abu Dhabi");
  await dialog.getByRole("button", { name: "Update row" }).click();
  await page.getByRole("button", { name: "Add 6 records" }).click();
  await expect(page.getByText("Added 6 records.")).toBeVisible();
  await page.getByRole("link", { name: "See your investments" }).click();
  await expect(page.locator(".piece-list > li")).toHaveCount(3);
  await page.getByRole("link", { name: /Apple/ }).click();
  await expect(page.getByRole("button", { name: /^Delete: / })).toHaveCount(4);
});
