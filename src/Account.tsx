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
import { ChartLine, Gem, HandCoins } from "lucide-react";
import brandIcon from "../brand/logo/zewar.svg";
import type { Theme } from "./settings.ts";
import { ThemeButton } from "./Shell.tsx";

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

/** Signs the current account out, if a backend is set up. */
export async function signOut(): Promise<void> {
  const pending = getSupabase();
  if (!pending) return;
  const supabase = await pending;
  await supabase.auth.signOut();
}

function SignInForm({ callbackError }: { callbackError: string | null }) {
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

  return (
    <>
      {google && (
        <>
          <button
            type="button"
            className="google-button"
            onClick={signInWithGoogle}
            disabled={status.kind === "google"}
          >
            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24">
              <path
                fill="#4285F4"
                d="M21.6 12.2c0-.7-.1-1.4-.2-2.1H12v4h5.4a4.6 4.6 0 0 1-2 3v2.5h3.2c1.9-1.8 3-4.3 3-7.4Z"
              />
              <path
                fill="#34A853"
                d="M12 22c2.7 0 5-.9 6.6-2.4L15.4 17c-.9.6-2 1-3.4 1-2.6 0-4.8-1.8-5.6-4.1H3.1v2.6A10 10 0 0 0 12 22Z"
              />
              <path
                fill="#FBBC05"
                d="M6.4 13.9a6 6 0 0 1 0-3.8V7.5H3.1a10 10 0 0 0 0 9l3.3-2.6Z"
              />
              <path
                fill="#EA4335"
                d="M12 6c1.5 0 2.8.5 3.8 1.5l2.8-2.8A9.6 9.6 0 0 0 12 2a10 10 0 0 0-8.9 5.5l3.3 2.6A6 6 0 0 1 12 6Z"
              />
            </svg>
            {status.kind === "google"
              ? "Opening Google…"
              : "Continue with Google"}
          </button>
          <p className="divider">
            <span>or with your email</span>
          </p>
        </>
      )}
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
      <p className="muted small">We'll email you a link. No password needed.</p>
      <p role="status">
        {status.kind === "sent" && `Check ${status.email} for a sign-in link.`}
      </p>
      {status.kind === "error" ? (
        <p role="alert">{status.message}</p>
      ) : (
        status.kind === "idle" &&
        callbackError && <p role="alert">{callbackError}</p>
      )}
    </>
  );
}

const FEATURES = [
  { icon: Gem, text: "Every piece with its photos, karat, weight and receipt" },
  { icon: ChartLine, text: "What it's worth today against what you paid" },
  { icon: HandCoins, text: "An estimate of zakat on your gold and silver" },
];

/** The signed-out screen: what the app is on one side, sign-in on the other. */
export function AuthScreen({
  session,
  callbackError,
  reason,
  theme,
  onToggleTheme,
}: AuthState & {
  reason?: string;
  theme: Theme;
  onToggleTheme: () => void;
}) {
  const configured = getSupabase() !== null;
  let body: ReactNode;
  if (!configured) {
    body = (
      <>
        <h2 id="account-status">Sign-in isn't set up here</h2>
        <p>
          This copy of {product.name} has no server settings, so nobody can sign
          in and nothing can be saved.
        </p>
      </>
    );
  } else if (session === undefined) {
    body = <p role="status">Checking your session…</p>;
  } else {
    body = (
      <>
        <h2 id="account-status">Sign in</h2>
        <p className="muted">
          {reason ??
            `${product.name} keeps your collection in your account, so it's there on any device.`}
        </p>
        <SignInForm callbackError={callbackError} />
      </>
    );
  }
  return (
    <div className="auth-layout">
      <section className="auth-story">
        <a className="brand" href="#/">
          <img
            className="brand-icon"
            src={brandIcon}
            alt=""
            width={30}
            height={30}
          />
          {product.name}
        </a>
        <div className="auth-landing">
          <p className="eyebrow">Silsila Labs</p>
          <h1 id="page-title" tabIndex={-1}>
            {product.tagline}
          </h1>
          <p>
            {product.name} keeps a record of every piece of gold and jewellery
            you own: its karat and weight, when and where you bought it, what
            you paid, its condition and photos. It values the whole collection
            at today's rate and shows how it stands against what you spent.
          </p>
          <ul className="auth-features">
            {FEATURES.map(({ icon: Icon, text }) => (
              <li key={text}>
                <Icon size={19} aria-hidden />
                <span>{text}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>
      <section className="auth-side" aria-labelledby="account-status">
        <div className="auth-theme">
          <ThemeButton theme={theme} onToggle={onToggleTheme} />
        </div>
        <div className="auth-form">{body}</div>
      </section>
    </div>
  );
}

/** The signed-in account page. */
export function AccountPage({
  session,
  onSignOut,
  children,
}: {
  session: Session;
  onSignOut: () => void;
  children?: ReactNode;
}) {
  return (
    <div className="page">
      <div className="page-heading">
        <div>
          <h1 id="page-title" tabIndex={-1}>
            Your account
          </h1>
          <p>Your collection is saved to this account.</p>
        </div>
      </div>
      <section className="panel" aria-labelledby="account-status">
        <div className="panel-body">
          <h2 id="account-status">Signed in</h2>
          <p>
            You are signed in as <strong>{session.user.email}</strong>.
          </p>
          <button type="button" onClick={onSignOut}>
            Sign out
          </button>
        </div>
      </section>
      {children}
    </div>
  );
}
