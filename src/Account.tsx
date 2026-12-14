import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import type { Session } from "@supabase/supabase-js";
import {
  authCallbackError,
  authRedirectFrom,
  googleSignInEnabled,
  withoutAuthParams,
} from "./backend.ts";
import { getSupabase, supabaseConfig } from "./supabase.ts";
import { product } from "./product.ts";
import type { ReactNode } from "react";

type Status =
  | { kind: "idle" }
  | { kind: "sending" }
  | { kind: "google" }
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
              ? "That sign-in didn't complete. Try again in this browser."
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

export function Account({
  session,
  callbackError,
  children,
  reason,
}: AuthState & { children?: ReactNode; reason?: string }) {
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [google, setGoogle] = useState(false);
  const pending = getSupabase();

  useEffect(() => {
    if (!supabaseConfig) return;
    let active = true;
    googleSignInEnabled(supabaseConfig.url, supabaseConfig.key).then(
      (enabled) => {
        if (active) setGoogle(enabled);
      },
    );
    return () => {
      active = false;
    };
  }, []);

  async function signInWithGoogle() {
    if (!pending) return;
    setStatus({ kind: "google" });
    const supabase = await pending;
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: authRedirectFrom(location.href) },
    });
    // On success the browser leaves for Google, so only an error lands here.
    if (error) setStatus({ kind: "error", message: error.message });
  }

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
        <div className="panel-body">
          <h2 id="account-status">Sign-in isn't set up here</h2>
          <p>
            This copy of {product.name} has no server settings, so nobody can
            sign in and nothing can be saved.
          </p>
        </div>
      </section>
    );
  } else if (session === undefined) {
    body = <p role="status">Checking your session…</p>;
  } else if (session) {
    body = (
      <section className="panel" aria-labelledby="account-status">
        <div className="panel-body">
          <h2 id="account-status">Signed in</h2>
          <p>
            You are signed in as <strong>{session.user.email}</strong>.
          </p>
          <button type="button" onClick={signOut}>
            Sign out
          </button>
        </div>
      </section>
    );
  } else {
    body = (
      <section className="panel" aria-labelledby="account-status">
        <div className="panel-body">
          <h2 id="account-status">Sign in</h2>
          {google && (
            <>
              <button
                type="button"
                className="primary"
                onClick={signInWithGoogle}
                disabled={status.kind === "google"}
              >
                {status.kind === "google"
                  ? "Opening Google…"
                  : "Continue with Google"}
              </button>
              <p className="muted">Or sign in with your email.</p>
            </>
          )}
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
              className={google ? undefined : "primary"}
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
        </div>
      </section>
    );
  }

  return (
    <main className="wrap content">
      <p className="eyebrow">Account</p>
      <h1 id="page-title" tabIndex={-1}>
        Your account
      </h1>
      {reason && !session && <p>{reason}</p>}
      {body}
      {children}
    </main>
  );
}
