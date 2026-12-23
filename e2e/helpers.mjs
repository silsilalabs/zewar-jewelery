import { randomUUID } from "node:crypto";
import { expect } from "@playwright/test";
import { stack } from "./stack.mjs";

const { api, key, mail } = stack();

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

const mailTo = async (email) => {
  const query = encodeURIComponent(`to:"${email}"`);
  const response = await fetch(`${mail}/api/v1/search?query=${query}`);
  return (await response.json()).messages;
};

/** Asks for a sign-in link through the form and returns the link from the email it sends. */
export async function requestLink(page, email) {
  const before = (await mailTo(email)).length;
  await page.goto("/#/account");
  await page.getByRole("textbox", { name: /email/i }).fill(email);
  await page.getByRole("button", { name: /link/i }).click();
  await expect(page.getByText(email)).toBeVisible();
  await expect.poll(async () => (await mailTo(email)).length).toBe(before + 1);
  const [{ ID }] = await mailTo(email);
  const message = await (await fetch(`${mail}/api/v1/message/${ID}`)).json();
  const link = message.HTML.match(/href="([^"]*\/auth\/v1\/verify[^"]*)"/);
  expect(link, "the email holds a sign-in link").not.toBeNull();
  return link[1].replaceAll("&amp;", "&");
}

export async function signIn(page, email) {
  await page.goto(await requestLink(page, email));
  await expect(page.getByText(`You are signed in as ${email}.`)).toBeVisible();
}

export async function signOut(page, isMobile) {
  if (isMobile) await page.getByRole("button", { name: "More" }).click();
  await page.getByRole("button", { name: "Sign out" }).first().click();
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
