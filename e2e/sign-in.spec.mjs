// The signed-in app against a real Supabase: real emails, sessions, tables and photo storage.
import { randomBytes } from "node:crypto";
import { expect, test } from "@playwright/test";
import {
  PASSWORD,
  addPiece,
  callApi,
  callAsServer,
  choosePassword,
  fakePrices,
  newEmail,
  requestAccount,
  requestReset,
  signIn,
  signOut,
  signUp,
  signedInAs,
  tokenOf,
  trySignIn,
} from "./helpers.mjs";

test.beforeEach(({ page }) => fakePrices(page));

test("pieces and photos are still there after signing out and back in", async ({
  page,
  isMobile,
}) => {
  const email = newEmail();
  await signUp(page, email);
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
  await signUp(page, newEmail());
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
  await signUp(page, newEmail());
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

test("a confirmation link opened in another browser still confirms the account", async ({
  page,
  browser,
}) => {
  const email = newEmail();
  const link = await requestAccount(page, email);

  const elsewhere = await browser.newContext();
  const other = await elsewhere.newPage();
  await fakePrices(other);
  await other.goto(link);
  await expect(other.getByRole("alert")).toContainText(
    "Sign in with your password",
  );
  await signIn(other, email);
  await elsewhere.close();

  // The link is used up.
  await page.goto(link);
  await expect(page.getByRole("alert")).toContainText(
    /invalid or has expired/i,
  );
});

test("an email has to be confirmed before its password works", async ({
  page,
}) => {
  const email = newEmail();
  await requestAccount(page, email);
  // Supabase waits a second between emails to one address.
  await page.waitForTimeout(1500);
  await trySignIn(page, email);
  await expect(page.getByText("isn't confirmed yet")).toBeVisible();
});

test("a wrong password or a taken email is refused", async ({
  page,
  isMobile,
}) => {
  const email = newEmail();
  await signUp(page, email);
  await signOut(page, isMobile);

  await trySignIn(page, email, "not-the-password");
  await expect(page.getByRole("alert")).toContainText(
    "Incorrect email or password",
  );

  await page.getByRole("radio", { name: "Sign up" }).click();
  await page.locator('input[name="password"]').fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("alert")).toContainText("already exists");
});

test("a forgotten password can be replaced", async ({ page, isMobile }) => {
  const email = newEmail();
  await signUp(page, email);
  await signOut(page, isMobile);

  await page.goto(await requestReset(page, email));
  await expect(
    page.getByRole("heading", { name: "Choose a new password" }),
  ).toBeVisible();
  // Reloading before saving still asks, and once saved it doesn't ask again.
  await page.reload();
  await choosePassword(page, "another-made-up-one");
  await signedInAs(page, email);
  await page.reload();
  // Reloading the account page stays there.
  await expect(page.getByText(`You are signed in as ${email}.`)).toBeVisible();
  await signOut(page, isMobile);

  await trySignIn(page, email, PASSWORD);
  await expect(page.getByRole("alert")).toContainText("Incorrect");
  await signIn(page, email, "another-made-up-one");
});

test("someone who only used emailed links can set a password and keep their pieces", async ({
  page,
  isMobile,
}) => {
  const email = newEmail();
  // How Zewar used to make accounts: a sign-in link and no password.
  const made = await callApi("/auth/v1/otp", null, {
    method: "POST",
    body: JSON.stringify({ email, create_user: true }),
  });
  expect(made.ok).toBe(true);
  await page.waitForTimeout(1500);

  await page.goto(await requestReset(page, email));
  await choosePassword(page, PASSWORD);
  await signedInAs(page, email);
  await addPiece(page, "Kept ring");
  await signOut(page, isMobile);
  await signIn(page, email);
  await page.goto("/#/pieces");
  await expect(page.getByText("Kept ring")).toBeVisible();
});

test("the Google button doesn't wait for a slow settings check", async ({
  page,
}) => {
  const google = page.getByRole("button", { name: "Continue with Google" });
  let answer;
  const held = new Promise((resolve) => (answer = resolve));
  await page.route("**/auth/v1/settings", async (route) => {
    await held;
    await route.fulfill({ json: { external: { google: false } } });
  });
  await page.goto("/#/account");
  await expect(google).toBeVisible();
  answer();
  await expect(google).toHaveCount(0);
});

test("nobody can reach someone else's pieces or photos", async ({
  page,
  browser,
}) => {
  await signUp(page, newEmail());
  const id = await addPiece(page, "Private ring");
  const owner = await tokenOf(page);

  const elsewhere = await browser.newContext();
  const other = await elsewhere.newPage();
  await fakePrices(other);
  await signUp(other, newEmail());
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

test("a signed-in person chooses what a connected Sifr can see", async ({
  page,
}) => {
  await signUp(page, newEmail());
  await expect(
    page.getByText("Sifr is the Silsila Labs budget app"),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: /Open Sifr/ })).toHaveAttribute(
    "href",
    "https://qadr.silsilalabs.com/",
  );
  const box = (name) => page.getByRole("checkbox", { name });
  const jewellery = box(/^Jewellery and metals/);
  const investments = box(/^Stocks and ETFs/);
  const property = box(/^Property/);
  await expect(jewellery).toBeChecked();
  await expect(investments).not.toBeChecked();
  await expect(property).not.toBeChecked();
  // By keyboard: on a phone the bottom bar can cover a box that is only just in view.
  await investments.press("Space");
  await page.getByRole("button", { name: "Connect Sifr" }).click();
  const shown = page.getByText(/^ZW(-[2-9A-Z]{4}){3}$/);
  await expect(shown).toBeVisible();

  // Trade the code as Sifr's server would. The new link shares what was ticked.
  await callAsServer("/rest/v1/rpc/zewar_exchange_link_code", "POST", {
    p_code: await shown.textContent(),
    p_token_hash: randomBytes(32).toString("hex"),
  });
  await expect(page.getByText("Sifr is connected since")).toBeVisible({
    timeout: 10_000,
  });
  await expect(investments).toBeChecked();
  await expect(property).not.toBeChecked();

  const saved = page.waitForResponse(/zewar_set_link_sharing/);
  await property.press("Space");
  await saved;
  await page.reload();
  await expect(property).toBeChecked();
  await expect(investments).toBeChecked();
});
