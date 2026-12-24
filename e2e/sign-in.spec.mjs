// The signed-in app against a real Supabase: real emails, sessions, tables and photo storage.
import { expect, test } from "@playwright/test";
import {
  addPiece,
  callApi,
  fakePrices,
  newEmail,
  requestLink,
  signIn,
  signOut,
  tokenOf,
} from "./helpers.mjs";

test.beforeEach(({ page }) => fakePrices(page));

test("pieces and photos are still there after signing out and back in", async ({
  page,
  isMobile,
}) => {
  const email = newEmail();
  await signIn(page, email);
  // The one-time code is gone from the address, so it can't be bookmarked.
  expect(new URL(page.url()).search).toBe("");
  const id = await addPiece(page, "Test ring");

  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Test ring", level: 1 }),
  ).toBeVisible();

  await signOut(page, isMobile);
  await expect(page.getByText("Test ring")).toHaveCount(0);

  await signIn(page, email);
  await page.goto("/#/pieces");
  await expect(page.getByText("Test ring")).toBeVisible();
  // A fresh load has no copy of the photo in memory, so it comes from storage.
  await page.goto(`/#/pieces/${id}`);
  await page.reload();
  const photo = page.getByRole("list", { name: "Photos" }).getByRole("img");
  await expect(photo).toBeVisible();
  await expect
    .poll(() => photo.evaluate((img) => img.naturalWidth))
    .toBeGreaterThan(0);
});

test("a piece can be edited and deleted", async ({ page }) => {
  await signIn(page, newEmail());
  const id = await addPiece(page, "Test chain");
  await page.goto(`/#/pieces/${id}/edit`);
  await page.getByLabel("Name").fill("Renamed chain");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(
    page.getByRole("heading", { name: "Renamed chain", level: 1 }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Delete piece" }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page).toHaveURL(/#\/pieces$/);
  await page.reload();
  await expect(page.getByText("No owned pieces.")).toBeVisible();
});

test("a piece without a photo shows its shape, and a picked one is kept", async ({
  page,
}) => {
  await signIn(page, newEmail());
  const id = await addPiece(page, "Test earrings");
  await page.goto(`/#/pieces/${id}/edit`);
  await page.getByRole("button", { name: "Remove photo 1" }).click();
  await expect(page.getByRole("radio", { name: "Solitaire" })).toBeChecked();
  await page.getByRole("button", { name: "Show shapes for other" }).click();
  await page.getByRole("radio", { name: "Jhumka" }).check();
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(
    page.getByRole("heading", { name: "Test earrings", level: 1 }),
  ).toBeVisible();

  await page.goto("/#/pieces");
  await page.reload();
  const row = page.getByRole("listitem").filter({ hasText: "Test earrings" });
  await expect(row.locator(".piece-icon")).toBeVisible();
  await page.goto(`/#/pieces/${id}/edit`);
  await expect(page.getByRole("radio", { name: "Jhumka" })).toBeChecked();
});

test("a sign-in link works once, and only in the browser that asked for it", async ({
  page,
  browser,
}) => {
  const failed = page.getByRole("alert");
  const link = await requestLink(page, newEmail());

  const elsewhere = await browser.newContext();
  const other = await elsewhere.newPage();
  await fakePrices(other);
  await other.goto(link);
  await expect(other.getByRole("alert")).toContainText(
    "Try again in this browser",
  );
  await elsewhere.close();

  await page.goto(link);
  await expect(failed).toContainText(/invalid or has expired/i);
  await expect(page.getByRole("textbox", { name: /email/i })).toBeVisible();
});

test("nobody can reach someone else's pieces or photos", async ({
  page,
  browser,
}) => {
  await signIn(page, newEmail());
  const id = await addPiece(page, "Private ring");
  const owner = await tokenOf(page);

  const elsewhere = await browser.newContext();
  const other = await elsewhere.newPage();
  await fakePrices(other);
  await signIn(other, newEmail());
  await other.goto(`/#/pieces/${id}`);
  await expect(
    other.getByRole("heading", { name: "Piece not found" }),
  ).toBeVisible();
  const stranger = await tokenOf(other);
  await elsewhere.close();

  const piece = `/rest/v1/zewar_pieces?id=eq.${id}`;
  const photos = `/rest/v1/zewar_piece_photos?piece_id=eq.${id}`;
  const json = async (...args) => (await callApi(...args)).json();

  // The owner sees both, so the empty answers below mean refused rather than missing.
  expect(await json(piece, owner)).toHaveLength(1);
  const [photo] = await json(photos, owner);
  const file = `/storage/v1/object/authenticated/piece-photos/${photo.storage_path}`;
  expect((await callApi(file, owner)).status).toBe(200);

  expect(await json(piece, stranger)).toEqual([]);
  expect(await json(photos, stranger)).toEqual([]);
  expect((await callApi(file, stranger)).ok).toBe(false);
  const rename = { method: "PATCH", body: JSON.stringify({ name: "Taken" }) };
  expect(await json(piece, stranger, rename)).toEqual([]);
  expect(await json(piece, stranger, { method: "DELETE" })).toEqual([]);

  // Signed out, with only the public key.
  expect((await callApi(piece, null)).ok).toBe(false);
  expect((await callApi(file, null)).ok).toBe(false);

  const [kept] = await json(piece, owner);
  expect(kept.name).toBe("Private ring");
});

test("a signed-in person can make a code to connect Sifr", async ({ page }) => {
  await signIn(page, newEmail());
  await page.getByRole("button", { name: "Connect Sifr" }).click();
  await expect(page.getByText(/^ZW(-[2-9A-Z]{4}){3}$/)).toBeVisible();
});
