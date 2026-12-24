import { useEffect, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import {
  Alert,
  Button,
  Divider,
  Form,
  Panel,
  PanelBody,
  PanelHeading,
  PasswordField,
  SegmentedControl,
  Stack,
  Text,
  TextField,
} from "@silsilalabs/ui";
import {
  MIN_PASSWORD,
  authErrorMessage,
  authRedirectFrom,
  googleSignInEnabled,
} from "./backend.ts";
import { hrefFor, routeFrom } from "./settings.ts";
import { getSupabase, supabaseConfig } from "./supabase.ts";
import googleMark from "./assets/google.svg";

type Mode = "signin" | "signup" | "reset";
type Busy = "form" | "google" | null;

const SUBMIT: Record<Mode, string> = {
  signin: "Sign in",
  signup: "Create account",
  reset: "Send reset link",
};

/** Signing in opens the collection, not the account page. Other pages stay as asked for. */
function goHome() {
  if (routeFrom(location.hash).name === "account")
    location.hash = hrefFor({ name: "landing" });
}

/** Email and password sign-in, sign-up and password reset, plus Google. */
export function SignInForm({
  callbackError,
  subtitle,
}: {
  callbackError: string | null;
  subtitle: string;
}) {
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState(callbackError);
  const [notice, setNotice] = useState<string | null>(null);
  // Shown from the start, so a slow or failed settings check can't hide it.
  const [google, setGoogle] = useState(true);

  useEffect(() => {
    if (callbackError) setError(callbackError);
  }, [callbackError]);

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

  function switchTo(next: Mode) {
    setMode(next);
    setPassword("");
    setError(null);
    setNotice(null);
  }

  async function signInWithGoogle() {
    const pending = getSupabase();
    if (!pending) return;
    setError(null);
    setNotice(null);
    setBusy("google");
    try {
      const supabase = await pending;
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: authRedirectFrom(location.href) },
      });
      // On success the browser leaves for Google, so only an error lands here.
      if (!error) return;
      setError(authErrorMessage(error));
    } catch (error) {
      setError(authErrorMessage(error));
    }
    setBusy(null);
  }

  /** Runs the form's request and returns what to tell the person, if anything. */
  async function send(): Promise<string | null> {
    const pending = getSupabase();
    if (!pending) return null;
    const { auth } = await pending;
    const address = email.trim();
    const returnTo = authRedirectFrom(location.href);

    if (mode === "reset") {
      const { error } = await auth.resetPasswordForEmail(address, {
        redirectTo: returnTo,
      });
      if (error) throw error;
      return `If ${address} has an account, we've sent it a link to choose a new password. Open it in this browser.`;
    }

    if (mode === "signup") {
      const { data, error } = await auth.signUp({
        email: address,
        password,
        options: { emailRedirectTo: returnTo },
      });
      if (error) throw error;
      if (data.session) {
        goHome();
        return null;
      }
      // Supabase answers with no identities when the email already has an account.
      if (data.user?.identities?.length === 0)
        throw { code: "user_already_exists" };
      return `We've sent a link to ${address}. Open it to confirm your email and finish creating your account.`;
    }

    const { error } = await auth.signInWithPassword({
      email: address,
      password,
    });
    if (error?.code === "email_not_confirmed") {
      const { error: resendError } = await auth.resend({
        type: "signup",
        email: address,
        options: { emailRedirectTo: returnTo },
      });
      if (resendError) throw resendError;
      return `Your email isn't confirmed yet. We've sent a new link to ${address}.`;
    }
    if (error) throw error;
    goHome();
    return null;
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setError(null);
    setNotice(null);
    setBusy("form");
    try {
      const next = await send();
      // With the link opened, wherever that is, the password is what signs them in here.
      if (mode === "signup") switchTo("signin");
      setNotice(next);
    } catch (error) {
      setError(authErrorMessage(error));
    } finally {
      setBusy(null);
    }
  }

  return (
    <AuthPanel
      title={
        mode === "signin"
          ? "Sign in"
          : mode === "signup"
            ? "Create your account"
            : "Reset your password"
      }
      subtitle={
        mode === "reset"
          ? "We'll email you a link to choose a new password. It also works if you've never set one."
          : subtitle
      }
    >
      {mode !== "reset" && (
        <>
          {google && (
            <>
              <Button
                variant="secondary"
                fullWidth
                className="google-button"
                loading={busy === "google"}
                disabled={busy === "form"}
                onClick={() => void signInWithGoogle()}
              >
                <img src={googleMark} alt="" width={20} height={20} />
                {busy === "google" ? "Opening Google…" : "Continue with Google"}
              </Button>
              <Divider label="or with your email" />
            </>
          )}
          <SegmentedControl
            fullWidth
            aria-label="Sign in or create an account"
            value={mode}
            onChange={switchTo}
            options={[
              { value: "signin", label: "Sign in" },
              { value: "signup", label: "Sign up" },
            ]}
          />
        </>
      )}
      <Form onSubmit={(event) => void submit(event)}>
        <TextField
          label="Email address"
          type="email"
          name="email"
          autoComplete="email"
          required
          placeholder="you@example.com"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
        {mode !== "reset" && (
          <PasswordField
            // A fresh field for each mode, so password managers see the right kind.
            key={mode}
            label="Password"
            name="password"
            required
            {...(mode === "signup"
              ? {
                  autoComplete: "new-password",
                  minLength: MIN_PASSWORD,
                  hint: `At least ${MIN_PASSWORD} characters`,
                }
              : { autoComplete: "current-password" })}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        )}
        {error && <Alert tone="danger">{error}</Alert>}
        {notice && <Alert tone="info">{notice}</Alert>}
        <Button
          type="submit"
          variant="primary"
          fullWidth
          loading={busy === "form"}
          disabled={busy === "google"}
        >
          {busy === "form" ? "Please wait…" : SUBMIT[mode]}
        </Button>
      </Form>
      {mode === "signin" && (
        <Button variant="text" size="sm" onClick={() => switchTo("reset")}>
          Forgot password?
        </Button>
      )}
      {mode === "reset" && (
        <Button variant="text" size="sm" onClick={() => switchTo("signin")}>
          Back to sign in
        </Button>
      )}
    </AuthPanel>
  );
}

/** Shown after opening a password reset link, which has already signed the person in. */
export function NewPasswordForm({ email }: { email: string | undefined }) {
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const pending = getSupabase();
    if (!pending || busy) return;
    setError(null);
    setBusy(true);
    try {
      const { auth } = await pending;
      // useSession() hears about the change and moves on to the account.
      const { error } = await auth.updateUser({ password });
      if (error) throw error;
    } catch (error) {
      setError(authErrorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthPanel
      title="Choose a new password"
      subtitle={email ? `For ${email}` : undefined}
    >
      <Form onSubmit={(event) => void submit(event)}>
        {/* Tells password managers which account the new password is for. */}
        <input
          type="email"
          name="email"
          autoComplete="username"
          value={email ?? ""}
          readOnly
          hidden
        />
        <PasswordField
          label="New password"
          name="password"
          autoComplete="new-password"
          required
          minLength={MIN_PASSWORD}
          hint={`At least ${MIN_PASSWORD} characters`}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
        {error && <Alert tone="danger">{error}</Alert>}
        <Button type="submit" variant="primary" fullWidth loading={busy}>
          {busy ? "Please wait…" : "Save password"}
        </Button>
      </Form>
    </AuthPanel>
  );
}

function AuthPanel({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  return (
    <Panel aria-labelledby="account-status">
      <PanelHeading title={<span id="account-status">{title}</span>} />
      <PanelBody>
        <Stack gap="4">
          {subtitle && <Text tone="muted">{subtitle}</Text>}
          {children}
        </Stack>
      </PanelBody>
    </Panel>
  );
}
