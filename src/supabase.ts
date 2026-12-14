import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseConfigFrom } from "./backend.ts";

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
        flowType: "pkce",
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    }),
  );
  return client;
}
