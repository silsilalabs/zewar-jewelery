import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import type { Session } from "@supabase/supabase-js";
import {
  authCallbackError,
  authRedirectFrom,
  withoutAuthParams,
} from "./backend";
import { getSupabase } from "./supabase";

type Status =
  | { kind: "idle" }
  | { kind: "sending" }
  | { kind: "sent"; email: string }
  | { kind: "error"; message: string };

export type AuthState = {
  /** undefined while loading, null when signed out. */
  session: Session | null | undefined;
  /** Why a magic-link callback failed, if it did. */
  callbackError: string | null;
};

/** Tracks the signed-in session and any error from a magic-link callback. */
export function useSession(): AuthState {
  const [state, setState] = useState<AuthState>(() => ({
    session: getSupabase() ? undefined : null,
    // Read before the URL is cleaned below.
    callbackError: authCallbackError(location.href),
  }));
  useEffect(() => {
    const pending = getSupabase();
    if (!pending) return;
    let active = true;
    let unsubscribe = () => {};
    pending.then(async (supabase) => {
      // initialize() reports a failed code exchange, e.g. a link opened in another browser.
      const { error } = await supabase.auth.initialize();
      // A code with no resulting session means the link was opened where it wasn't requested.
      const hadCode = new URL(location.href).searchParams.has("code");
      const { data } = await supabase.auth.getSession();
      const cleaned = withoutAuthParams(location.href);
      if (cleaned) history.replaceState(history.state, "", cleaned);
      if (!active) return;
      setState((previous) => ({
        session: data.session,
        callbackError: data.session
          ? null
          : (previous.callbackError ??
            (error || hadCode
              ? "That sign-in link didn't work. Request a new one and open it in this browser."
              : null)),
      }));
      const listener = supabase.auth.onAuthStateChange((_event, next) => {
        setState((previous) => ({
          session: next,
          callbackError: next ? null : previous.callbackError,
        }));
      });
      unsubscribe = () => listener.data.subscription.unsubscribe();
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);
  return state;
}

export function Account({ session, callbackError }: AuthState) {
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const pending = getSupabase();

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!pending) return;
    const email = String(new FormData(event.currentTarget).get("email") ?? "")
      .trim()
      .toLowerCase();
    setStatus({ kind: "sending" });
    const supabase = await pending;
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: authRedirectFrom(location.href) },
    });
    setStatus(
      error
        ? { kind: "error", message: error.message }
        : { kind: "sent", email },
    );
  }

  async function signOut() {
    if (!pending) return;
    const supabase = await pending;
    await supabase.auth.signOut();
    setStatus({ kind: "idle" });
  }

  let body;
  if (!pending) {
    body = (
      <section className="panel" aria-labelledby="account-status">
        <h2 id="account-status">No backend connected</h2>
        <p>
          Accounts need a Supabase project. Copy <code>.env.example</code> to{" "}
          <code>.env.local</code>, add the project URL and publishable key, and
          restart the dev server. See <code>docs/backend.md</code>.
        </p>
      </section>
    );
  } else if (session === undefined) {
    body = <p role="status">Checking your session…</p>;
  } else if (session) {
    body = (
      <section className="panel" aria-labelledby="account-status">
        <h2 id="account-status">Signed in</h2>
        <p>
          You are signed in as <strong>{session.user.email}</strong>.
        </p>
        <button type="button" onClick={signOut}>
          Sign out
        </button>
      </section>
    );
  } else {
    body = (
      <section className="panel" aria-labelledby="account-status">
        <h2 id="account-status">Sign in</h2>
        <p>We'll email you a link. No password needed.</p>
        <form className="stack" onSubmit={signIn}>
          <label htmlFor="email">Email</label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            required
          />
          <button
            type="submit"
            className="primary"
            disabled={status.kind === "sending"}
          >
            {status.kind === "sending" ? "Sending…" : "Email me a link"}
          </button>
        </form>
        <p role="status">
          {status.kind === "sent" &&
            `Check ${status.email} for a sign-in link.`}
        </p>
        {status.kind === "error" ? (
          <p role="alert">{status.message}</p>
        ) : (
          status.kind === "idle" &&
          callbackError && <p role="alert">{callbackError}</p>
        )}
      </section>
    );
  }

  return (
    <main className="wrap content">
      <p className="eyebrow">Account</p>
      <h1 id="page-title" tabIndex={-1}>
        Your account
      </h1>
      {body}
    </main>
  );
}
