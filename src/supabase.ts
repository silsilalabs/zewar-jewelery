import type { SupabaseClient } from "@supabase/supabase-js";
import { personFrom, sessionKey, supabaseConfigFrom } from "./backend.ts";
import type { Person } from "./backend.ts";

// Null when the Supabase variables are unset: the starter still runs as a static site.
export const supabaseConfig = supabaseConfigFrom(import.meta.env);

let client: Promise<SupabaseClient> | undefined;

/** Loads the SDK only when a backend is configured and something actually needs it. */
export function getSupabase(): Promise<SupabaseClient> | null {
  if (!supabaseConfig) return null;
  const { url, key } = supabaseConfig;
  client ??= import("@supabase/supabase-js").then(({ createClient }) =>
    createClient(url, key, {
      auth: {
        storageKey: sessionKey(url),
        flowType: "pkce",
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    }),
  );
  return client;
}

/** Who was signed in here last, before the SDK has loaded and checked with the server. */
export function lastSignedIn(): Person | null {
  if (!supabaseConfig) return null;
  try {
    return personFrom(localStorage.getItem(sessionKey(supabaseConfig.url)));
  } catch {
    return null;
  }
}
