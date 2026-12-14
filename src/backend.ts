// Pure Supabase configuration checks. Kept free of the SDK so tests can run them directly.

export type SupabaseConfig = { url: string; key: string };

export type BackendEnv = {
  VITE_SUPABASE_URL?: string;
  VITE_SUPABASE_PUBLISHABLE_KEY?: string;
  // Older Supabase projects call the same browser-safe key the "anon" key.
  VITE_SUPABASE_ANON_KEY?: string;
};

const localHosts = new Set(["localhost", "127.0.0.1", "[::1]"]);

/**
 * Returns the browser-safe Supabase settings, or null when the app should run without a backend.
 * Throws on values that would be unsafe or obviously wrong, so a bad deploy fails loudly.
 */
export function supabaseConfigFrom(env: BackendEnv): SupabaseConfig | null {
  const rawUrl = env.VITE_SUPABASE_URL?.trim() ?? "";
  const key =
    env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    env.VITE_SUPABASE_ANON_KEY?.trim() ||
    "";
  if (!rawUrl && !key) return null;
  if (!rawUrl || !key) {
    throw new Error(
      "Set both VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY, or neither.",
    );
  }
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new Error("VITE_SUPABASE_URL is not a valid URL.");
  }
  const local = localHosts.has(url.hostname);
  if (url.protocol !== "https:" && !(local && url.protocol === "http:")) {
    throw new Error(
      "VITE_SUPABASE_URL must use https (http only for localhost).",
    );
  }
  if (isSecretKey(key)) {
    throw new Error(
      "The Supabase key is a secret or service_role key. Use the publishable (anon) key in the browser.",
    );
  }
  return { url: url.origin, key };
}

export function isSecretKey(key: string): boolean {
  if (key.startsWith("sb_secret_")) return true;
  const parts = key.split(".");
  if (parts.length !== 3) return false;
  try {
    const payload = JSON.parse(
      atob(parts[1].replace(/-/g, "+").replace(/_/g, "/")),
    ) as { role?: unknown };
    return payload.role === "service_role";
  } catch {
    return false;
  }
}

/** Where a magic link returns to: this page's address with the account route, without old auth params. */
export function authRedirectFrom(href: string): string {
  const url = new URL(href);
  url.search = "";
  url.hash = "#/account";
  return url.toString();
}

const authCallbackParams = ["code", "error", "error_code", "error_description"];

/** The error a failed magic-link callback reports, if any. Read it before the URL is cleaned. */
export function authCallbackError(href: string): string | null {
  const url = new URL(href);
  if (!url.searchParams.has("error")) return null;
  return (
    url.searchParams.get("error_description") ||
    "Sign-in didn't complete. Request a new link and try again."
  );
}

/** Removes one-time auth callback parameters so they are not bookmarked or shared. Returns null if nothing changed. */
export function withoutAuthParams(href: string): string | null {
  const url = new URL(href);
  let changed = false;
  for (const name of [...url.searchParams.keys()]) {
    if (authCallbackParams.includes(name) || name.startsWith("sb_")) {
      url.searchParams.delete(name);
      changed = true;
    }
  }
  return changed ? url.toString() : null;
}

/**
 * True when the Supabase project has Google sign-in turned on, read from its public
 * /auth/v1/settings. Any failure counts as off, so the button only shows when it can work.
 */
export async function googleSignInEnabled(
  url: string,
  key: string,
  fetcher: typeof fetch = fetch,
): Promise<boolean> {
  try {
    const response = await fetcher(`${url}/auth/v1/settings`, {
      headers: { apikey: key },
    });
    if (!response.ok) return false;
    const data = (await response.json().catch(() => null)) as {
      external?: { google?: unknown };
    } | null;
    return data?.external?.google === true;
  } catch {
    return false;
  }
}
