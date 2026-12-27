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

/** Where an emailed link or Google returns to: the home page at this address, without old auth params. */
export function authRedirectFrom(href: string): string {
  const url = new URL(href);
  url.search = "";
  url.hash = "#/";
  return url.toString();
}

const authCallbackParams = ["code", "error", "error_code", "error_description"];

/** The error a failed return from an emailed link or Google reports, if any. Read it before the URL is cleaned. */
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

/** Where the Supabase SDK keeps the session in this browser. The same as its own default. */
export function sessionKey(url: string): string {
  return `sb-${new URL(url).hostname.split(".")[0]}-auth-token`;
}

/** Who a session is for. */
export type Person = { id: string; email: string | undefined };

/** Who the saved session is for, read without the SDK. The server hasn't checked it yet. */
export function personFrom(savedSession: string | null): Person | null {
  try {
    const { user, refresh_token } = JSON.parse(savedSession ?? "null") ?? {};
    if (typeof user?.id !== "string" || !refresh_token) return null;
    return {
      id: user.id,
      email: typeof user.email === "string" ? user.email : undefined,
    };
  } catch {
    return null;
  }
}

/** The shortest password Zewar accepts, the same as Sifr. */
export const MIN_PASSWORD = 8;

/** What to tell someone when signing in, signing up or resetting a password fails. */
export function authErrorMessage(error: unknown): string {
  const { code, message } = (error ?? {}) as {
    code?: unknown;
    message?: unknown;
  };
  switch (code) {
    case "invalid_credentials":
      return "Incorrect email or password. If you've never set a password, use Forgot password? to choose one.";
    case "user_already_exists":
    case "email_exists":
      return "An account with this email already exists. Sign in instead, or reset your password if you don't have one.";
    case "email_address_not_authorized":
      return "We can't send email to that address yet. Continue with Google instead.";
    case "over_email_send_rate_limit":
      return "Too many emails have been sent. Wait a while and try again.";
  }
  return typeof message === "string" && message
    ? message
    : "Something went wrong. Try again.";
}

/**
 * Whether to offer Google sign-in. Only a clear "off" in the Supabase project's public
 * /auth/v1/settings hides it, so a slow or failed check doesn't take away a working option.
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
    if (!response.ok) return true;
    const data = (await response.json()) as {
      external?: { google?: unknown };
    } | null;
    return data?.external?.google !== false;
  } catch {
    return true;
  }
}
