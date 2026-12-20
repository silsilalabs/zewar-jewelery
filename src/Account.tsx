import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import {
  Alert,
  Button,
  Inline,
  LoginForm,
  Panel,
  PanelBody,
  PanelFooter,
  PanelHeading,
  Spinner,
  Text,
} from "@silsilalabs/ui";
import type { LoginSubmission } from "@silsilalabs/ui";
import {
  authCallbackError,
  authRedirectFrom,
  googleSignInEnabled,
  withoutAuthParams,
} from "./backend.ts";
import { getSupabase, supabaseConfig } from "./supabase.ts";
import { product } from "./product.ts";
import { ArrowRight, ChartLine, Gem, HandCoins, LogOut } from "lucide-react";
import brandIcon from "../brand/logo/zewar.svg";
import googleMark from "./assets/google.svg";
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

function SignInForm({
  callbackError,
  subtitle,
}: {
  callbackError: string | null;
  subtitle: string;
}) {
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

  async function signIn({ email }: LoginSubmission) {
    if (!pending) return;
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

  const errorMessage =
    status.kind === "error"
      ? status.message
      : status.kind === "idle"
        ? callbackError
        : null;

  return (
    <LoginForm
      mode="magic-link"
      title={<span id="account-status">Sign in</span>}
      subtitle={subtitle}
      loading={status.kind === "sending"}
      error={errorMessage}
      linkSentTo={status.kind === "sent" ? status.email : null}
      onResetLinkSent={() => setStatus({ kind: "idle" })}
      onSubmit={signIn}
      googleSlot={
        google ? (
          <Button
            variant="secondary"
            fullWidth
            className="google-button"
            loading={status.kind === "google"}
            onClick={() => void signInWithGoogle()}
          >
            <img src={googleMark} alt="" width={20} height={20} />
            {status.kind === "google"
              ? "Opening Google…"
              : "Continue with Google"}
          </Button>
        ) : undefined
      }
    />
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
  onDemo,
}: AuthState & {
  reason?: string;
  theme: Theme;
  onToggleTheme: () => void;
  onDemo: () => void;
}) {
  const configured = getSupabase() !== null;
  let body: ReactNode;
  if (!configured) {
    body = (
      <Panel aria-labelledby="account-status">
        <PanelHeading
          title={<span id="account-status">Sign-in isn't set up here</span>}
        />
        <PanelBody>
          <Alert tone="info">
            This copy of {product.name} has no server settings, so nobody can
            sign in and nothing can be saved.
          </Alert>
        </PanelBody>
      </Panel>
    );
  } else if (session === undefined) {
    body = (
      <Inline gap="3" align="center" role="status">
        <Spinner size="sm" decorative />
        <Text tone="muted">Checking your session…</Text>
      </Inline>
    );
  } else {
    body = (
      <SignInForm
        callbackError={callbackError}
        subtitle={
          reason ??
          `${product.name} keeps your collection in your account, so it's there on any device.`
        }
      />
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
        <div className="auth-form">
          {body}
          <div className="divider">
            <span>or</span>
          </div>
          <Button
            variant="secondary"
            fullWidth
            trailingIcon={ArrowRight}
            flipTrailingIconInRtl
            className="demo-button"
            onClick={onDemo}
          >
            Explore the demo
          </Button>
          <p className="auth-footnote">
            Sample pieces, nothing saved and no account needed.
          </p>
        </div>
      </section>
    </div>
  );
}

/** The account page in the demo: nothing is saved, and signing in starts a real collection. */
export function DemoAccountPage({ onLeave }: { onLeave: () => void }) {
  return (
    <div className="page">
      <div className="page-heading">
        <div>
          <h1 id="page-title" tabIndex={-1}>
            Demo collection
          </h1>
          <p>You're looking at sample pieces. Nothing here is saved.</p>
        </div>
      </div>
      <Panel aria-labelledby="account-status">
        <PanelHeading title={<span id="account-status">Not signed in</span>} />
        <PanelBody>
          <Text tone="muted">
            Your changes last until you close or reload this page. Sign in to
            keep a collection of your own in your account.
          </Text>
        </PanelBody>
        <PanelFooter>
          <Button variant="primary" onClick={onLeave}>
            Sign in to save
          </Button>
        </PanelFooter>
      </Panel>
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
      <Panel aria-labelledby="account-status">
        <PanelHeading title={<span id="account-status">Signed in</span>} />
        <PanelBody>
          <Text>
            You are signed in as <strong>{session.user.email}</strong>.
          </Text>
        </PanelBody>
        <PanelFooter>
          <Button variant="secondary" leadingIcon={LogOut} onClick={onSignOut}>
            Sign out
          </Button>
        </PanelFooter>
      </Panel>
      {children}
    </div>
  );
}
