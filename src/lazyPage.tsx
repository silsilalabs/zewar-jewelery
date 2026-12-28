// Pages downloaded apart from the first screen, so opening the app fetches and runs less.
import { lazy, useState } from "react";
import type { ComponentType } from "react";

const RELOADED_KEY = "zewar.reloaded-for-update";

/**
 * Each release renames its files, so a page left open across one can ask for a file that's
 * gone. Reloading gets the new release. Only once in a while, in case that isn't the reason.
 */
function reloadForUpdate(problem: unknown): Promise<never> {
  try {
    const last = Number(sessionStorage.getItem(RELOADED_KEY));
    if (navigator.onLine && Date.now() - last > 60_000) {
      sessionStorage.setItem(RELOADED_KEY, String(Date.now()));
      location.reload();
      // Nothing more to show: the page is on its way out.
      return new Promise(() => {});
    }
  } catch {
    // Without storage a reload could repeat forever, so there isn't one.
  }
  return Promise.reject(problem);
}

export type LazyPage<P> = ComponentType<P> & {
  /** Downloads the page ahead of time. */
  preload: () => Promise<unknown>;
};

export function lazyPage<P extends object>(
  load: () => Promise<ComponentType<P>>,
): LazyPage<P> {
  let ready: ComponentType<P> | null = null;
  const get = () => load().then((page) => (ready = page));
  const Waiting = lazy(() =>
    get().then((page) => ({ default: page }), reloadForUpdate),
  ) as unknown as ComponentType<P>;
  function Page(props: P) {
    // One that's already here shows straight away, without a spinner in between.
    const [Current] = useState(() => ready ?? Waiting);
    return <Current {...props} />;
  }
  return Object.assign(Page, {
    preload: () => (ready ? Promise.resolve() : get().catch(() => {})),
  });
}
