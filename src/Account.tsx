import type { ReactNode } from "react";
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
import type { AuthState } from "./session.ts";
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
  email,
  onSignOut,
  children,
}: {
  email: string | undefined;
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
            You are signed in as <strong>{email}</strong>.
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
