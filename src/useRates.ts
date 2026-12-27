import { useCallback, useEffect, useMemo, useState } from "react";
import { KARAT_FINENESS, METALS, isStandard, rateKey } from "./metals.ts";
import type { Metal, Rates } from "./metals.ts";
import {
  fetchSpot,
  fetchStored,
  isFresh,
  lastKnownSpot,
  mergeSpot,
} from "./prices.ts";
import type { Spot } from "./prices.ts";
import { product } from "./product.ts";
import { supabaseConfig } from "./supabase.ts";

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
  // The first version saved a single gold number here; that shape is dropped and refetched.
  return value &&
    value.filsPerFineGram &&
    typeof value.filsPerFineGram === "object" &&
    typeof value.filsPerFineGram.gold === "number" &&
    typeof value.fetchedAt === "string"
    ? value
    : null;
}

/** Reads saved board rates, keyed metal-fineness. Keys from the first version were gold karats. */
function readManual(): Record<string, number> {
  const value = readJson(MANUAL_KEY);
  const manual: Record<string, number> = {};
  if (value && typeof value === "object") {
    for (const [key, fils] of Object.entries(value)) {
      if (typeof fils !== "number" || fils <= 0) continue;
      const karat = KARAT_FINENESS[Number(key)];
      if (karat) {
        manual[rateKey("gold", karat)] = Math.round(fils);
        continue;
      }
      const [metal, fineness] = key.split("-");
      if (
        METALS.includes(metal as Metal) &&
        isStandard(metal as Metal, Number(fineness))
      )
        manual[key] = Math.round(fils);
    }
  }
  return manual;
}

export type RatesState = {
  spot: Spot | null;
  /** Null until a price is known, from the live feed or the last saved one. */
  rates: Rates | null;
  manual: Record<string, number>;
  loading: boolean;
  error: string | null;
  refresh: () => void;
  setManual: (metal: Metal, fineness: number, fils: number | null) => void;
};

const NO_MANUAL: Record<string, number> = {};

/**
 * Live prices and board rates. In the demo, board rates entered by hand stay in memory
 * and start empty, so trying them out never changes the real collection's rates.
 */
export function useRates(demo = false): RatesState {
  const [spot, setSpot] = useState<Spot | null>(readSpot);
  const [saved, setSaved] = useState(() => ({
    demo,
    manual: demo ? NO_MANUAL : readManual(),
  }));
  const manual = useMemo(
    () =>
      saved.demo === demo ? saved.manual : demo ? NO_MANUAL : readManual(),
    [saved, demo],
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (tick === 0 && isFresh(spot, new Date())) return;
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    const keep = (next: Spot) => {
      setSpot(next);
      writeJson(SPOT_KEY, next);
    };
    fetchSpot(controller.signal)
      .then((fetched) => keep(mergeSpot(readSpot(), fetched)))
      .catch(async () => {
        if (controller.signal.aborted) return;
        const stored = await fetchStored(supabaseConfig, controller.signal);
        if (controller.signal.aborted) return;
        const known = lastKnownSpot(readSpot(), stored);
        if (known) keep(known);
        setError(
          known
            ? "Live prices can't be reached right now, so these are the last known ones."
            : "Live prices can't be reached right now.",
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
  const setManual = useCallback(
    (metal: Metal, fineness: number, fils: number | null) => {
      setSaved((previous) => {
        const base =
          previous.demo === demo
            ? previous.manual
            : demo
              ? NO_MANUAL
              : readManual();
        const next = { ...base };
        const key = rateKey(metal, fineness);
        if (fils && fils > 0) next[key] = fils;
        else delete next[key];
        if (!demo) writeJson(MANUAL_KEY, next);
        return { demo, manual: next };
      });
    },
    [demo],
  );

  // The same object until a price changes, so lists needn't value everything again.
  const rates = useMemo<Rates | null>(
    () =>
      spot || Object.keys(manual).length > 0
        ? { spot: spot?.filsPerFineGram ?? {}, manual }
        : null,
    [spot, manual],
  );
  return { spot, rates, manual, loading, error, refresh, setManual };
}
