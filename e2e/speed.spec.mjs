// What this device keeps between visits, and how little a list of photos downloads.
import { expect, test } from "@playwright/test";
import {
  addPiece,
  callApi,
  fakePrices,
  newEmail,
  signIn,
  signOut,
  signUp,
  tokenOf,
} from "./helpers.mjs";

test.beforeEach(({ page }) => fakePrices(page));

/** Holds back every answer from Supabase until the returned function is called. */
async function slowServer(page) {
  let answer;
  const held = new Promise((resolve) => (answer = resolve));
  await page.route(/\/(rest|auth)\/v1\//, async (route) => {
    await held;
    await route.continue();
  });
  return answer;
}

const kept = (page) =>
  page.evaluate(async () => ({
    copies: Object.keys(localStorage).filter((k) => k.includes("-copy-")),
    pictures: await caches.keys(),
  }));

test("the last pieces show before the server answers, then today's do", async ({
  page,
}) => {
  await signUp(page, newEmail());
  const id = await addPiece(page, "Test ring");
  await page.goto("/#/pieces");
  await expect(page.getByRole("link", { name: /Test ring/ })).toBeVisible();
  await expect.poll(async () => (await kept(page)).copies.length).toBe(2);
  const token = await tokenOf(page);
  const renamed = await callApi(`/rest/v1/zewar_pieces?id=eq.${id}`, token, {
    method: "PATCH",
    body: JSON.stringify({ name: "Renamed elsewhere" }),
  });
  expect(renamed.ok).toBe(true);

  const answer = await slowServer(page);
  await page.reload();
  await expect(page.getByRole("link", { name: /Test ring/ })).toBeVisible();
  await expect(page.locator(".piece-list img")).toBeVisible();
  // The old name can't be edited over the new one: the form waits for the account.
  await page.goto(`/#/pieces/${id}/edit`);
  await expect(page.getByText("Loading…")).toBeVisible();
  await expect(page.getByLabel("Name")).toHaveCount(0);
  answer();
  await expect(page.getByLabel("Name")).toHaveValue("Renamed elsewhere");
  await page.goto("/#/pieces");
  await expect(
    page.getByRole("link", { name: /Renamed elsewhere/ }),
  ).toBeVisible();
});

test("signing out removes what this device kept", async ({
  page,
  isMobile,
}) => {
  await signUp(page, newEmail());
  await addPiece(page, "Test ring");
  await page.goto("/#/pieces");
  await expect(page.locator(".piece-list img")).toBeVisible();
  await expect
    .poll(() => kept(page))
    .toEqual({
      copies: expect.arrayContaining(["zewar-copy-pieces"]),
      pictures: ["zewar-copy-thumbs"],
    });
  await signOut(page, isMobile);
  await expect.poll(() => kept(page)).toEqual({ copies: [], pictures: [] });
  await page.reload();
  await expect(page.getByRole("textbox", { name: /email/i })).toBeVisible();
  await expect(page.getByText("Test ring")).toHaveCount(0);
});

test("a save that finishes after changing accounts isn't shown in the new one", async ({
  page,
  isMobile,
}) => {
  const next = newEmail();
  await signUp(page, next);
  await signOut(page, isMobile);
  await signUp(page, newEmail());

  let answer;
  const held = new Promise((resolve) => (answer = resolve));
  await page.route(/\/rest\/v1\/zewar_pieces/, async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    const response = await route.fetch();
    await held;
    await route.fulfill({ response });
  });
  await page.goto("/#/pieces/new");
  await page.getByLabel("Name").fill("Late ring");
  await page.getByLabel("Gold weight (g)").fill("5");
  const saving = page.waitForRequest(
    (r) => r.method() === "POST" && r.url().includes("/zewar_pieces"),
  );
  await page.getByRole("button", { name: "Add piece" }).click();
  await saving;

  // These stay within the page, so the save is still waiting when the next person signs in.
  await signOut(page, isMobile);
  await signIn(page, next);
  await page.goto("/#/pieces");
  await expect(page.getByText(/^No \w+ pieces\.$/)).toBeVisible();
  const answered = page.waitForResponse(
    (r) => r.request().method() === "POST" && r.url().includes("/zewar_pieces"),
  );
  answer();
  await answered;
  // Long enough for a wrongly shown piece to be drawn.
  await page.waitForTimeout(1000);
  await page.goto("/#/pieces");
  await expect(page.getByText(/^No \w+ pieces\.$/)).toBeVisible();
  await expect(page.getByText("Late ring")).toHaveCount(0);
});

test("a list downloads small pictures, once", async ({ page, browser }) => {
  const email = newEmail();
  await signUp(page, email);
  const id = await addPiece(page, "Test ring");

  // Another device, which has kept nothing yet.
  const other = await browser.newContext({
    storageState: {
      cookies: [],
      origins: (await page.context().storageState()).origins.map((o) => ({
        ...o,
        localStorage: o.localStorage.filter((i) => i.name.startsWith("sb-")),
      })),
    },
  });
  const phone = await other.newPage();
  await fakePrices(phone);
  const files = [];
  phone.on("request", (r) => {
    if (r.method() === "GET" && r.url().includes("/storage/v1/object/"))
      files.push(r.url());
  });
  await phone.goto("/#/pieces");
  await expect(phone.locator(".piece-list img")).toBeVisible();
  expect(files).toEqual([expect.stringMatching(/-thumb\.jpg/)]);
  await phone.reload();
  await expect(phone.locator(".piece-list img")).toBeVisible();
  expect(files).toHaveLength(1);

  // The piece's own page still has the full photo, and deleting it leaves no file behind.
  await phone.goto(`/#/pieces/${id}`);
  await expect(phone.getByRole("img", { name: /photo 1/ })).toBeVisible();
  expect(files.at(-1)).not.toContain("-thumb");
  const token = await tokenOf(phone);
  const [photo] = await (
    await callApi(`/rest/v1/zewar_piece_photos?piece_id=eq.${id}`, token)
  ).json();
  const small = photo.storage_path.replace(".jpg", "-thumb.jpg");
  const file = (path) =>
    callApi(`/storage/v1/object/piece-photos/${path}`, token);
  expect((await file(small)).status).toBe(200);
  await phone.getByRole("button", { name: /delete/i }).click();
  await phone
    .getByRole("alertdialog")
    .or(phone.getByRole("dialog"))
    .getByRole("button", { name: /delete/i })
    .click();
  await expect(phone).toHaveURL(/#\/pieces$/);
  for (const path of [photo.storage_path, small])
    await expect.poll(async () => (await file(path)).status).not.toBe(200);
  await other.close();
});

test("photos from before small pictures existed still show, and get one", async ({
  page,
}) => {
  await signUp(page, newEmail());
  const id = await addPiece(page, "Older ring");
  const token = await tokenOf(page);
  const [photo] = await (
    await callApi(`/rest/v1/zewar_piece_photos?piece_id=eq.${id}`, token)
  ).json();
  const bucket = "/storage/v1/object/piece-photos";
  const small = photo.storage_path.replace(".jpg", "-thumb.jpg");
  const removed = await callApi(bucket, token, {
    method: "DELETE",
    body: JSON.stringify({ prefixes: [small] }),
  });
  expect(await removed.json()).toHaveLength(1);
  await page.evaluate(() => caches.delete("zewar-copy-thumbs"));
  await page.goto("/#/pieces");
  await page.reload();
  await expect(page.locator(".piece-list img")).toBeVisible();
  await expect
    .poll(async () => (await callApi(`${bucket}/${small}`, token)).status)
    .toBe(200);
});
