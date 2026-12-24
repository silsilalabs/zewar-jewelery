import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import {
  Alert,
  Button,
  Divider,
  Heading,
  Icon,
  Inline,
  Panel,
  PanelBody,
  PanelFooter,
  PanelHeading,
  Spinner,
  Text,
  Logo,
} from "@silsilalabs/ui";
import { authCallbackError, withoutAuthParams } from "./backend.ts";
import { getSupabase } from "./supabase.ts";
import { product } from "./product.ts";
import {
  ArrowRight,
  ChartLine,
  ChartNoAxesCombined,
  Gem,
  HandCoins,
  LogOut,
} from "lucide-react";
import type { Theme } from "./settings.ts";
import { ThemeButton } from "./Shell.tsx";
import { NewPasswordForm, SignInForm } from "./SignIn.tsx";
import { PageHeader } from "./ui.tsx";

export type AuthState = {
  /** undefined while loading, null when signed out. */
  session: Session | null | undefined;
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
  const [state, setState] = useState<AuthState>(() => ({
    session: getSupabase() ? undefined : null,
    // Read before the URL is cleaned below.
    callbackError: authCallbackError(location.href),
    choosingPassword: false,
  }));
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

const FEATURES = [
  { icon: Gem, text: "Every piece with its photos, karat, weight and receipt" },
  {
    icon: ChartNoAxesCombined,
    text: "Stocks, ETFs and property, with every buy and sale",
  },
  { icon: ChartLine, text: "What it's worth today against what you paid" },
  { icon: HandCoins, text: "An estimate of zakat on any mix of it" },
];

/** The signed-out screen: what the app is on one side, sign-in on the other. */
export function AuthScreen({
  session,
  callbackError,
  choosingPassword,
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
  } else if (session && choosingPassword) {
    body = <NewPasswordForm email={session.user.email} />;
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
        <a className="shell-brand" href="#/">
          <Logo brand="zewar" variant="mark" decorative />
          {product.name}
        </a>
        <div className="auth-landing">
          <Text variant="label" tone="primary" weight="semibold">
            Silsila Labs
          </Text>
          <Heading level={1} size="display" id="page-title" tabIndex={-1}>
            {product.tagline}
          </Heading>
          <Text tone="muted">
            {product.name} keeps a record of what you own: every piece of gold
            and jewellery with its karat, weight and photos, and your stocks and
            ETFs. It shows what they're worth today, what you paid and the
            profit you've made.
          </Text>
          <ul className="auth-features">
            {FEATURES.map(({ icon, text }) => (
              <li key={text}>
                <Icon icon={icon} size="sm" tone="primary" />
                <Text as="span">{text}</Text>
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
          {!session && (
            <>
              <Divider label="or" />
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
              <Text variant="caption" tone="muted" align="center">
                Sample pieces, nothing saved and no account needed.
              </Text>
            </>
          )}
        </div>
      </section>
    </div>
  );
}

/** The account page in the demo: nothing is saved, and signing in starts a real collection. */
export function DemoAccountPage({ onLeave }: { onLeave: () => void }) {
  return (
    <div className="page">
      <PageHeader
        title="Demo collection"
        description="You're looking at sample pieces. Nothing here is saved."
      />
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
      <PageHeader
        title="Your account"
        description="Your collection is saved to this account."
      />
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
