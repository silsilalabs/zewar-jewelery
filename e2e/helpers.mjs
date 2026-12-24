import { randomUUID } from "node:crypto";
import { expect } from "@playwright/test";
import { stack } from "./stack.mjs";

const { api, key, mail, serverKey } = stack();

/** A made-up address nobody else in the run uses. */
export const newEmail = () => `person-${randomUUID()}@example.com`;

/** Answers price requests with made-up prices, so tests don't depend on xaus.com. */
export async function fakePrices(page) {
  await page.route("https://xaus.com/**", (route) =>
    route.fulfill({
      json: route.request().url().includes("/spot")
        ? {
            xau: { price: 400, currency: "AED", unit: "gram" },
            silver_usd_oz: 30,
          }
        : { currency: "USD", points: [{ c: 1000 }] },
    }),
  );
}

/** Makes both live price sources fail, except for the metals gold-api.com is given. */
export async function breakPrices(page, goldApi = {}) {
  await page.route("https://xaus.com/**", (route) =>
    route.fulfill({ status: 503, json: { error: "usage_exceeded" } }),
  );
  await page.route("https://api.gold-api.com/**", (route) => {
    const symbol = route.request().url().split("/").pop();
    return goldApi[symbol]
      ? route.fulfill({
          json: { symbol, currency: "USD", price: goldApi[symbol] },
        })
      : route.abort();
  });
}

/** Writes to the database as a server function would. */
export async function callAsServer(path, method, body) {
  const response = await fetch(api + path, {
    method,
    headers: {
      apikey: serverKey,
      Authorization: `Bearer ${serverKey}`,
      "Content-Type": "application/json",
      Prefer: "resolution=merge-duplicates",
    },
    body: JSON.stringify(body),
  });
  expect(response.ok, `${method} ${path}`).toBe(true);
}

/** Saves a gold price as the `prices` server function would. */
export async function storeGoldPrice(filsPerGram, minutesAgo) {
  const at = new Date(Date.now() - minutesAgo * 60_000).toISOString();
  await callAsServer("/rest/v1/zewar_metal_prices", "POST", {
    metal: "gold",
    fils_per_gram: filsPerGram,
    as_of: at,
    fetched_at: at,
    source: "gold-api.com",
  });
}

const mailTo = async (email) => {
  const query = encodeURIComponent(`to:"${email}"`);
  const response = await fetch(`${mail}/api/v1/search?query=${query}`);
  return (await response.json()).messages;
};

/** Runs `ask`, which makes the app send an email, and returns the link in that email. */
async function linkFrom(email, ask) {
  const before = (await mailTo(email)).length;
  await ask();
  await expect.poll(async () => (await mailTo(email)).length).toBe(before + 1);
  const [{ ID }] = await mailTo(email);
  const message = await (await fetch(`${mail}/api/v1/message/${ID}`)).json();
  const link = message.HTML.match(/href="([^"]*\/auth\/v1\/verify[^"]*)"/);
  expect(link, "the email holds a link").not.toBeNull();
  return link[1].replaceAll("&amp;", "&");
}

export const PASSWORD = "made-up-password-1";

/** Checks that signing in opened the home page, then which account it is on the account page. */
export async function signedInAs(page, email) {
  await expect(
    page.getByRole("link", { name: "Portfolio", exact: true }).first(),
  ).toHaveAttribute("aria-current", "page");
  await page.goto("/#/account");
  await expect(page.getByText(`You are signed in as ${email}.`)).toBeVisible();
}

const emailBox = (page) => page.getByRole("textbox", { name: /email/i });
const passwordBox = (page) =>
  page.getByLabel(/password/i, { exact: false }).and(page.locator("input"));

/** Fills in the sign-up form and returns the link from the confirmation email. */
export async function requestAccount(page, email) {
  await page.goto("/#/account");
  await page.getByRole("radio", { name: "Sign up" }).click();
  await emailBox(page).fill(email);
  await passwordBox(page).fill(PASSWORD);
  return linkFrom(email, async () => {
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByText(`We've sent a link to ${email}`)).toBeVisible();
  });
}

/** Makes an account and leaves the page signed in to it. */
export async function signUp(page, email) {
  await page.goto(await requestAccount(page, email));
  await signedInAs(page, email);
}

/** Fills in and sends the sign-in form. */
export async function trySignIn(page, email, password = PASSWORD) {
  await page.goto("/#/account");
  await emailBox(page).fill(email);
  await passwordBox(page).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}

export async function signIn(page, email, password) {
  await trySignIn(page, email, password);
  await signedInAs(page, email);
}

/** Asks for a password reset and returns the link from the email. */
export async function requestReset(page, email) {
  await page.goto("/#/account");
  await page.getByRole("button", { name: "Forgot password?" }).click();
  await emailBox(page).fill(email);
  return linkFrom(email, async () => {
    await page.getByRole("button", { name: "Send reset link" }).click();
    await expect(page.getByText(`If ${email} has an account`)).toBeVisible();
  });
}

export async function choosePassword(page, password) {
  await expect(
    page.getByRole("heading", { name: "Choose a new password" }),
  ).toBeVisible();
  await passwordBox(page).fill(password);
  await page.getByRole("button", { name: "Save password" }).click();
}

export async function signOut(page, isMobile) {
  if (isMobile) await page.getByRole("button", { name: "More" }).click();
  // On a phone the button is in the More sheet, which covers the account page's own.
  const menu = isMobile ? page.getByRole("dialog") : page;
  await menu.getByRole("button", { name: "Sign out" }).first().click();
  await expect(page.getByRole("textbox", { name: /email/i })).toBeVisible();
}

const PHOTO = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

/** Adds a piece with one photo through the form and returns its id. */
export async function addPiece(page, name) {
  await page.goto("/#/pieces/new");
  await page.getByLabel("Name").fill(name);
  await page.getByLabel("Gold weight (g)").fill("10");
  await page
    .locator('input[type="file"]')
    .setInputFiles({ name: "ring.png", mimeType: "image/png", buffer: PHOTO });
  await expect(page.getByRole("img", { name: "Photo 1" })).toBeVisible();
  await page.getByRole("button", { name: "Add piece" }).click();
  await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();
  return new URL(page.url()).hash.split("/").pop();
}

/** The signed-in page's own access token. */
export const tokenOf = (page) =>
  page.evaluate(() => {
    const saved = Object.keys(localStorage).find((k) =>
      /^sb-.*-auth-token$/.test(k),
    );
    return JSON.parse(localStorage.getItem(saved)).access_token;
  });

/** Calls Supabase directly, as someone skipping the app's screens would. */
export const callApi = (path, token, init = {}) =>
  fetch(api + path, {
    ...init,
    headers: {
      apikey: key,
      "Content-Type": "application/json",
      Prefer: "return=representation",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });
