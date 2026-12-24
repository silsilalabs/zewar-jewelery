import { product } from "../product.ts";
import {
  Alert,
  Button,
  ButtonLink,
  Checkbox,
  CopyButton,
  Heading,
  Inline,
  Logo,
  Panel,
  PanelBody,
  PanelHeading,
  Stack,
  Text,
} from "@silsilalabs/ui";
import { useCallback, useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { getSupabase } from "../supabase.ts";

// Sifr's main address: people signed in there are signed in at this one.
const SIFR_URL = "https://qadr.silsilalabs.com/";

type Sharing = {
  share_jewellery: boolean;
  share_investments: boolean;
  share_property: boolean;
};

type Link = Sharing & {
  id: string;
  app: string;
  created_at: string;
  last_used_at: string | null;
};

const CHOICES: {
  key: keyof Sharing;
  label: string;
  description: string;
}[] = [
  {
    key: "share_jewellery",
    label: "Jewellery and metals",
    description:
      "The total weight, cost and count for each metal and purity. No names.",
  },
  {
    key: "share_investments",
    label: "Stocks and ETFs",
    description:
      "Each one you own, with its name, what it's worth and what you paid.",
  },
  {
    key: "share_property",
    label: "Property",
    description:
      "Each one you own, with its name, what it's worth and what you paid. Add any mortgage in Sifr.",
  },
];

function SharingChoices({
  sharing,
  onChange,
  disabled,
}: {
  sharing: Sharing;
  onChange: (next: Sharing) => void;
  disabled: boolean;
}) {
  return (
    <div role="group" aria-label="What Sifr can see">
      <Stack gap="3">
        {CHOICES.map(({ key, label, description }) => (
          <Checkbox
            key={key}
            label={label}
            description={description}
            isSelected={sharing[key]}
            isDisabled={disabled}
            onChange={(on) => onChange({ ...sharing, [key]: on })}
          />
        ))}
      </Stack>
    </div>
  );
}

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
  // What a new connection will share. Only jewellery, until the person says otherwise.
  const [sharing, setSharing] = useState<Sharing>({
    share_jewellery: true,
    share_investments: false,
    share_property: false,
  });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    const pending = getSupabase();
    if (!pending) return;
    const supabase = await pending;
    const { data, error } = await supabase
      .from("zewar_links")
      .select(
        "id, app, created_at, last_used_at, share_jewellery, share_investments, share_property",
      )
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
    const { data, error } = await supabase.rpc("zewar_create_link_code", {
      p_jewellery: sharing.share_jewellery,
      p_investments: sharing.share_investments,
      p_property: sharing.share_property,
    });
    setBusy(false);
    if (error) setMessage(error.message);
    else setCode({ text: String(data), until: Date.now() + 10 * 60 * 1000 });
  }

  async function changeSharing(link: Link, next: Sharing) {
    const show = (shown: Sharing) =>
      setLinks(
        (all) =>
          all?.map((l) => (l.id === link.id ? { ...l, ...shown } : l)) ?? null,
      );
    setBusy(true);
    setMessage(null);
    show(next);
    const supabase = await getSupabase()!;
    const { data, error } = await supabase.rpc("zewar_set_link_sharing", {
      p_link_id: link.id,
      p_jewellery: next.share_jewellery,
      p_investments: next.share_investments,
      p_property: next.share_property,
    });
    setBusy(false);
    if (error) {
      show(link);
      setMessage("That couldn't be changed just now. Try again.");
    } else if (data === false) {
      setMessage("Sifr is no longer connected.");
      void load();
    }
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
              Sifr is connected since {day(sifr.created_at)}.
              {sifr.last_used_at && ` Last checked ${day(sifr.last_used_at)}.`}{" "}
              Choose what it can see. A change shows in Sifr the next time it
              updates, usually within 15 minutes.
            </Text>
            <SharingChoices
              sharing={sifr}
              // Ignored while one is saving. Turning the boxes off would lose the
              // keyboard's place.
              onChange={(next) => {
                if (!busy) void changeSharing(sifr, next);
              }}
              disabled={false}
            />
            <Text tone="muted">
              Sifr never sees photos, notes, shops, brokers or purchase dates.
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
              Connect it to count what you own in your net worth there. Choose
              what it can see. You can change this later.
            </Text>
            <SharingChoices
              sharing={sharing}
              onChange={setSharing}
              disabled={busy || code !== null}
            />
            <Text tone="muted">
              Sifr never sees photos, notes, shops, brokers or purchase dates.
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
                <Button
                  variant="primary"
                  onClick={makeCode}
                  loading={busy}
                  disabled={!Object.values(sharing).some(Boolean)}
                >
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
