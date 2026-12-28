// Who is signed in. Kept apart from the account pages, which load later.
import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { authCallbackError, withoutAuthParams } from "./backend.ts";
import type { Person } from "./backend.ts";
import { getSupabase, lastSignedIn, supabaseConfig } from "./supabase.ts";

export type AuthState = {
  /** undefined while loading, null when signed out. */
  session: Session | null | undefined;
  /** Who was signed in here last, while that session is being checked. */
  expected: Person | null;
  /** Why returning from an emailed link or Google failed, if it did. */
  callbackError: string | null;
  /** True after a password reset link signed the person in, until they choose a password. */
  choosingPassword: boolean;
};

// Kept for this tab, so reloading before choosing a password asks again.
const CHOOSING_KEY = "zewar.choosing-password";

function wasChoosingPassword(): boolean {
  try {
    return sessionStorage.getItem(CHOOSING_KEY) !== null;
  } catch {
    return false;
  }
}

function rememberChoosing(choosing: boolean) {
  try {
    if (choosing) sessionStorage.setItem(CHOOSING_KEY, "1");
    else sessionStorage.removeItem(CHOOSING_KEY);
  } catch {
    // Without storage, a reload skips the question and the old password stays.
  }
}

/** Tracks the signed-in session and any error from returning by an emailed link or Google. */
export function useSession(): AuthState {
  const [state, setState] = useState<AuthState>(() => {
    // A link may be about to sign in someone else, or to ask for a new password first.
    const returning = new URL(location.href).searchParams.has("code");
    const person = lastSignedIn();
    return {
      // With no saved session and no link to follow, there is nothing to wait for.
      session: supabaseConfig && (person || returning) ? undefined : null,
      expected: returning || wasChoosingPassword() ? null : person,
      // Read before the URL is cleaned below.
      callbackError: authCallbackError(location.href),
      choosingPassword: false,
    };
  });
  useEffect(() => {
    const pending = getSupabase();
    if (!pending) return;
    let active = true;
    let unsubscribe = () => {};
    // Links and Google come back with a code. Without a session it can't be used here.
    const hadCode = new URL(location.href).searchParams.has("code");
    pending.then(async (supabase) => {
      if (!active) return;
      // Listening starts before initialize(), which is what announces a reset link.
      const listener = supabase.auth.onAuthStateChange((event, next) => {
        // The code below reports the first session, along with any error.
        if (event === "INITIAL_SESSION") return;
        // Other open tabs hear about a reset link too; only the one it opened should ask.
        if (event === "PASSWORD_RECOVERY" && hadCode) rememberChoosing(true);
        if (event === "USER_UPDATED" || !next) rememberChoosing(false);
        setState((previous) => ({
          session: next,
          expected: null,
          callbackError: next ? null : previous.callbackError,
          choosingPassword: wasChoosingPassword(),
        }));
      });
      unsubscribe = () => listener.data.subscription.unsubscribe();
      // initialize() reports a failed code exchange, e.g. a link opened in another browser.
      const { error } = await supabase.auth.initialize();
      const { data } = await supabase.auth.getSession();
      const cleaned = withoutAuthParams(location.href);
      if (cleaned) history.replaceState(history.state, "", cleaned);
      if (!active) return;
      setState((previous) => ({
        session: data.session,
        expected: null,
        choosingPassword: data.session !== null && wasChoosingPassword(),
        callbackError: data.session
          ? null
          : (previous.callbackError ??
            (error || hadCode
              ? "That link didn't sign you in here. Sign in with your password, or ask for a new link in this browser."
              : null)),
      }));
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);
  return state;
}

/** Signs the current account out, if a backend is set up. */
export async function signOut(): Promise<void> {
  const pending = getSupabase();
  if (!pending) return;
  const supabase = await pending;
  await supabase.auth.signOut();
}
