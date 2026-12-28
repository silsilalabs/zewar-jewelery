import test from "node:test";
import assert from "node:assert/strict";
import { savedThumbs } from "../src/savedThumbs.ts";

/** Just enough of the browser's Cache Storage. */
function fakeCaches() {
  const all = new Map();
  return {
    all,
    async open(name) {
      if (!all.has(name)) all.set(name, new Map());
      const kept = all.get(name);
      return {
        match: async (path) => kept.get(path)?.clone(),
        put: async (path, response) => void kept.set(path, response),
      };
    },
    delete: async (name) => all.delete(name),
  };
}

test("a picture that arrives after signing out isn't kept", async (t) => {
  globalThis.caches = fakeCaches();
  t.after(() => delete globalThis.caches);
  const picture = new Blob(["picture"]);

  const keep = savedThumbs.keeper();
  await keep("before", picture);
  assert.equal(await (await savedThumbs.get("before")).text(), "picture");

  await savedThumbs.forget();
  await keep("after", picture);
  assert.equal(caches.all.size, 0);

  // The next person to sign in can keep theirs.
  await savedThumbs.keeper()("next", picture);
  assert.equal(await (await savedThumbs.get("next")).text(), "picture");
});
