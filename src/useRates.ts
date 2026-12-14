import { useCallback, useEffect, useState } from "react";
import { isKarat } from "./gold.ts";
import type { Karat, Rates } from "./gold.ts";
import { fetchSpot, isFresh } from "./prices.ts";
import type { Spot } from "./prices.ts";
import { product } from "./product.ts";

const SPOT_KEY = `${product.storagePrefix}-spot`;
const MANUAL_KEY = `${product.storagePrefix}-board-rates`;

function readJson(key: string): unknown {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage may be off; rates then last only for this visit.
  }
}

function readSpot(): Spot | null {
  const value = readJson(SPOT_KEY) as Spot | null;
  return value &&
    typeof value.filsPerFineGram === "number" &&
    typeof value.fetchedAt === "string"
    ? value
    : null;
}

function readManual(): Partial<Record<Karat, number>> {
  const value = readJson(MANUAL_KEY);
  const manual: Partial<Record<Karat, number>> = {};
  if (value && typeof value === "object") {
    for (const [key, fils] of Object.entries(value)) {
      const karat = Number(key);
      if (isKarat(karat) && typeof fils === "number" && fils > 0)
        manual[karat] = Math.round(fils);
    }
  }
  return manual;
}

export type RatesState = {
  spot: Spot | null;
  /** Null until a price is known, from the live feed or the last saved one. */
  rates: Rates | null;
  manual: Partial<Record<Karat, number>>;
  loading: boolean;
  error: string | null;
  refresh: () => void;
  setManual: (karat: Karat, fils: number | null) => void;
};

export function useRates(): RatesState {
  const [spot, setSpot] = useState<Spot | null>(readSpot);
  const [manual, setManualState] = useState(readManual);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (tick === 0 && isFresh(spot, new Date())) return;
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    fetchSpot(controller.signal)
      .then((next) => {
        setSpot(next);
        writeJson(SPOT_KEY, next);
      })
      .catch((reason: unknown) => {
        if (controller.signal.aborted) return;
        setError(
          reason instanceof Error && reason.name !== "TypeError"
            ? reason.message
            : "The live gold price couldn't be reached.",
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
    // Only a manual refresh or the first visit fetches; spot is read once from storage.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick]);

  const refresh = useCallback(() => setTick((n) => n + 1), []);
  const setManual = useCallback((karat: Karat, fils: number | null) => {
    setManualState((previous) => {
      const next = { ...previous };
      if (fils && fils > 0) next[karat] = fils;
      else delete next[karat];
      writeJson(MANUAL_KEY, next);
      return next;
    });
  }, []);

  const hasManual = Object.keys(manual).length > 0;
  const rates: Rates | null =
    spot || hasManual
      ? { spotFilsPerFineGram: spot?.filsPerFineGram ?? null, manual }
      : null;
  return { spot, rates, manual, loading, error, refresh, setManual };
}
