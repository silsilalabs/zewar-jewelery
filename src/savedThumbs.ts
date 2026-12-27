// Small photo copies kept on this device, so a list shows its pictures at once on the next
// visit. They go with the other saved copies when the person signs out.
import { product } from "./product.ts";

const NAME = `${product.storagePrefix}-copy-thumbs`;
const PATH = "/saved-thumb/";

/** Runs `work` with the saved pictures, or does nothing where the browser can't keep any. */
async function using<T>(work: (kept: Cache) => Promise<T>): Promise<T | null> {
  try {
    return await work(await caches.open(NAME));
  } catch {
    return null;
  }
}

export const savedThumbs = {
  async get(id: string): Promise<Blob | null> {
    return using(async (kept) => {
      const found = await kept.match(PATH + id);
      return found ? found.blob() : null;
    });
  },
  async put(id: string, picture: Blob): Promise<void> {
    await using((kept) => kept.put(PATH + id, new Response(picture)));
  },
  /** Deletes the pictures of photos that no longer exist. */
  async keepOnly(ids: ReadonlySet<string>): Promise<void> {
    await using(async (kept) => {
      for (const request of await kept.keys()) {
        const id = new URL(request.url).pathname.slice(PATH.length);
        if (!ids.has(id)) await kept.delete(request);
      }
    });
  },
  async forget(): Promise<void> {
    try {
      await caches.delete(NAME);
    } catch {
      // The browser never kept any.
    }
  },
};
