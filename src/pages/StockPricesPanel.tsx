import { useState } from "react";
import type { FormEvent } from "react";
import {
  Alert,
  Button,
  Form,
  Link,
  Panel,
  PanelBody,
  PanelHeading,
  Text,
  TextField,
} from "@silsilalabs/ui";
import type { StockPricesState } from "../useStockPrices.ts";

const message = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

/** Where a person adds or removes their own Twelve Data key. */
export function StockPricesPanel({ prices }: { prices: StockPricesState }) {
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function run(work: () => Promise<void>) {
    setBusy(true);
    setProblem(null);
    try {
      await work();
      setKey("");
    } catch (error) {
      setProblem(message(error));
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!key.trim()) return setProblem("Paste your key first.");
    void run(() => prices.connect(key.trim()));
  }

  if (prices.connected === null) return null;
  return (
    <Panel aria-labelledby="stock-prices-title">
      <PanelHeading
        title={<span id="stock-prices-title">Automatic US prices</span>}
      />
      <PanelBody>
        {prices.connected ? (
          <>
            <Text>
              Your US stocks and ETFs update from Twelve Data when you open the
              app. You still enter prices for other markets yourself.
            </Text>
            {problem && <Alert tone="danger">{problem}</Alert>}
            <div>
              <Button
                variant="secondary"
                loading={busy}
                onClick={() => void run(prices.disconnect)}
              >
                Stop and remove my key
              </Button>
            </div>
          </>
        ) : (
          <Form onSubmit={submit}>
            <Text>
              Add a free key from{" "}
              <Link href="https://twelvedata.com/pricing" external>
                Twelve Data
              </Link>{" "}
              and your US stocks and ETFs update on their own. The free plan is
              for your own use and covers 800 prices a day.
            </Text>
            <TextField
              label="Twelve Data key"
              type="password"
              autoComplete="off"
              hint="It's kept on the server and never shown again."
              value={key}
              onChange={(e) => setKey(e.target.value)}
              error={problem ?? undefined}
            />
            <div>
              <Button type="submit" variant="primary" loading={busy}>
                Turn on
              </Button>
            </div>
          </Form>
        )}
      </PanelBody>
    </Panel>
  );
}
