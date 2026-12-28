import test from "node:test";
import assert from "node:assert/strict";
import {
  authCallbackError,
  authRedirectFrom,
  isSecretKey,
  supabaseConfigFrom,
  withoutAuthParams,
  personFrom,
  sessionKey,
} from "../src/backend.ts";

function fakeJwt(payload) {
  const part = (value) =>
    Buffer.from(JSON.stringify(value)).toString("base64url");
  return `${part({ alg: "HS256" })}.${part(payload)}.signature`;
}

test("the app runs without a backend when nothing is set", () => {
  assert.equal(supabaseConfigFrom({}), null);
  assert.equal(
    supabaseConfigFrom({
      VITE_SUPABASE_URL: " ",
      VITE_SUPABASE_PUBLISHABLE_KEY: "",
    }),
    null,
  );
});

test("a complete config is accepted and normalized", () => {
  assert.deepEqual(
    supabaseConfigFrom({
      VITE_SUPABASE_URL: "https://example.supabase.co/",
      VITE_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_abc",
    }),
    { url: "https://example.supabase.co", key: "sb_publishable_abc" },
  );
  assert.deepEqual(
    supabaseConfigFrom({
      VITE_SUPABASE_URL: "http://127.0.0.1:54321",
      VITE_SUPABASE_ANON_KEY: fakeJwt({ role: "anon" }),
    })?.url,
    "http://127.0.0.1:54321",
  );
});

test("half-set, insecure, or secret configs fail loudly", () => {
  assert.throws(() =>
    supabaseConfigFrom({ VITE_SUPABASE_URL: "https://example.supabase.co" }),
  );
  assert.throws(() =>
    supabaseConfigFrom({ VITE_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_abc" }),
  );
  assert.throws(() =>
    supabaseConfigFrom({
      VITE_SUPABASE_URL: "http://example.supabase.co",
      VITE_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_abc",
    }),
  );
  assert.throws(() =>
    supabaseConfigFrom({
      VITE_SUPABASE_URL: "not a url",
      VITE_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_abc",
    }),
  );
  for (const key of ["sb_secret_abc", fakeJwt({ role: "service_role" })]) {
    assert.equal(isSecretKey(key), true);
    assert.throws(
      () =>
        supabaseConfigFrom({
          VITE_SUPABASE_URL: "https://example.supabase.co",
          VITE_SUPABASE_PUBLISHABLE_KEY: key,
        }),
      /secret or service_role/,
    );
  }
  assert.equal(isSecretKey(fakeJwt({ role: "anon" })), false);
});

test("magic links return to the account route and callback params are removed", () => {
  assert.equal(
    authRedirectFrom("https://app.example/base/?code=old#/account"),
    "https://app.example/base/#/",
  );
  assert.equal(
    withoutAuthParams(
      "https://app.example/?code=abc&sb_flow_id=x&keep=1#/account",
    ),
    "https://app.example/?keep=1#/account",
  );
  assert.equal(withoutAuthParams("https://app.example/#/account"), null);
});

test("a failed callback's error is reported", () => {
  assert.equal(
    authCallbackError(
      "https://app.example/?error=access_denied&error_description=Link+expired#/account",
    ),
    "Link expired",
  );
  assert.match(
    authCallbackError("https://app.example/?error=x") ?? "",
    /new link/,
  );
  assert.equal(authCallbackError("https://app.example/?code=abc"), null);
});

test("Google sign-in is hidden only when the project turns it off", async () => {
  const { googleSignInEnabled } = await import("../src/backend.ts");
  const reply = (status, body) => async (url, init) => {
    assert.equal(url, "https://example.supabase.co/auth/v1/settings");
    assert.equal(init.headers.apikey, "sb_publishable_abc");
    return new Response(JSON.stringify(body), { status });
  };
  const check = (fetcher) =>
    googleSignInEnabled(
      "https://example.supabase.co",
      "sb_publishable_abc",
      fetcher,
    );
  assert.equal(await check(reply(200, { external: { google: true } })), true);
  assert.equal(await check(reply(200, { external: { google: false } })), false);
  assert.equal(await check(reply(200, { external: {} })), true);
  assert.equal(await check(reply(500, {})), true);
  assert.equal(
    await check(async () => {
      throw new Error("offline");
    }),
    true,
  );
});

test("sign-in errors say what to do next", async () => {
  const { authErrorMessage } = await import("../src/backend.ts");
  assert.match(
    authErrorMessage({ code: "invalid_credentials", message: "Invalid" }),
    /Incorrect email or password\..*Forgot password/,
  );
  assert.match(
    authErrorMessage({ code: "user_already_exists" }),
    /already exists/,
  );
  assert.equal(authErrorMessage(new Error("Server said no")), "Server said no");
  assert.match(authErrorMessage(null), /Try again/);
});

test("the saved session says who was here, and anything else says nobody", () => {
  assert.equal(
    sessionKey("https://made-up-ref.supabase.co"),
    "sb-made-up-ref-auth-token",
  );
  const user = { id: "u1", email: "person@example.com" };
  const saved = JSON.stringify({ refresh_token: "made-up", user });
  assert.deepEqual(personFrom(saved), user);
  for (const nobody of [
    null,
    "",
    "{half",
    "null",
    "{}",
    '{"user":{"id":"u1"}}',
  ])
    assert.equal(personFrom(nobody), null, String(nobody));
});
