import { product } from "../product.ts";
import {
  Alert,
  Button,
  ButtonLink,
  CopyButton,
  Heading,
  Inline,
  Logo,
  Panel,
  PanelBody,
  PanelHeading,
  Text,
} from "@silsilalabs/ui";
import { useCallback, useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { getSupabase } from "../supabase.ts";

// Sifr's main address: people signed in there are signed in at this one.
const SIFR_URL = "https://qadr.silsilalabs.com/";

type Link = {
  id: string;
  app: string;
  created_at: string;
  last_used_at: string | null;
};

function day(iso: string): string {
  return new Date(iso).toLocaleDateString("en-AE", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/** Account > Connected apps: make a code for Sifr, and see or end the link. */
export function ConnectedApps({
  session,
}: {
  session: Session | null | undefined;
}) {
  const [links, setLinks] = useState<Link[] | null>(null);
  const [code, setCode] = useState<{ text: string; until: number } | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    const pending = getSupabase();
    if (!pending) return;
    const supabase = await pending;
    const { data, error } = await supabase
      .from("zewar_links")
      .select("id, app, created_at, last_used_at")
      .is("revoked_at", null)
      .order("created_at", { ascending: false });
    if (error) setMessage("Your connected apps couldn't be loaded just now.");
    else setLinks((data ?? []) as Link[]);
  }, []);

  useEffect(() => {
    if (session) void load();
  }, [session, load]);

  // A linked code disappears from view once used, so check again while one is showing.
  useEffect(() => {
    if (!code) return;
    const timer = setInterval(() => {
      if (Date.now() > code.until) setCode(null);
      else void load();
    }, 5000);
    return () => clearInterval(timer);
  }, [code, load]);

  // Once Sifr has used the code, the code has done its job.
  const linked = links?.some((l) => l.app === "sifr") ?? false;
  useEffect(() => {
    if (linked) setCode(null);
  }, [linked]);

  if (!session) return null;

  async function makeCode() {
    setBusy(true);
    setMessage(null);
    const supabase = await getSupabase()!;
    const { data, error } = await supabase.rpc("zewar_create_link_code");
    setBusy(false);
    if (error) setMessage(error.message);
    else setCode({ text: String(data), until: Date.now() + 10 * 60 * 1000 });
  }

  async function disconnect(id: string) {
    setBusy(true);
    const supabase = await getSupabase()!;
    const { error } = await supabase.rpc("zewar_revoke_link", {
      p_link_id: id,
    });
    setBusy(false);
    if (error) setMessage("That app couldn't be disconnected just now.");
    else {
      setMessage("Sifr is disconnected. It keeps the last total it had.");
      void load();
    }
  }

  const sifr = links?.find((l) => l.app === "sifr");
  const openSifr = (
    <ButtonLink variant="ghost" href={SIFR_URL} external>
      Open Sifr
    </ButtonLink>
  );

  return (
    <Panel aria-labelledby="apps-title">
      <PanelHeading title={<span id="apps-title">Connected apps</span>} />
      <PanelBody>
        <Inline gap="2" align="center">
          <Logo brand="sifr" variant="mark" size="sm" decorative />
          <Heading level={3} size="section">
            Sifr
          </Heading>
        </Inline>
        <Text>
          Sifr is the Silsila Labs budget app, made for the UAE. It brings your
          bank accounts, spending, budgets, bills and net worth together, so you
          can see where your money goes. It's separate from {product.name} and
          has its own account.
        </Text>
        {sifr ? (
          <>
            <Text>
              Sifr is connected since {day(sifr.created_at)}. It sees the total
              weight, cost and count of your pieces for each metal and purity,
              and nothing else: no names, photos, notes or shops.
              {sifr.last_used_at && ` Last checked ${day(sifr.last_used_at)}.`}
            </Text>
            <Inline gap="2">
              <Button
                variant="secondary"
                onClick={() => disconnect(sifr.id)}
                disabled={busy}
              >
                Disconnect Sifr
              </Button>
              {openSifr}
            </Inline>
          </>
        ) : (
          <>
            <Text>
              Connect it to count your pieces in your net worth there. Sifr will
              see the total weight, cost and count for each metal and purity,
              and nothing else.
            </Text>
            {code ? (
              <>
                <Text>
                  In Sifr, open Settings, choose Connect {product.name} and
                  enter this code within 10 minutes:
                </Text>
                <Inline gap="2" align="center">
                  <Text className="link-code" mono aria-live="polite">
                    <strong>{code.text}</strong>
                  </Text>
                  <CopyButton value={code.text} label="Copy the code" />
                </Inline>
                <div>{openSifr}</div>
              </>
            ) : (
              <Inline gap="2">
                <Button variant="primary" onClick={makeCode} loading={busy}>
                  Connect Sifr
                </Button>
                {openSifr}
              </Inline>
            )}
          </>
        )}
        {message && (
          <Alert tone="info" role="status">
            {message}
          </Alert>
        )}
      </PanelBody>
    </Panel>
  );
}
