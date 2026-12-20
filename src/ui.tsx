import { useEffect, useState } from "react";
import { Card } from "@silsilalabs/ui";
import type { CardProps } from "@silsilalabs/ui";
import { formatMoney, formatPercent } from "./metals.ts";
import type { PieceStore } from "./store.ts";

/** Domain card wrapping `@silsilalabs/ui` Card without copying library styles. */
export function PieceCard({ className, ...props }: CardProps) {
  return (
    <Card
      as="div"
      interactive
      padding="4"
      className={className ? `piece-card ${className}` : "piece-card"}
      {...props}
    />
  );
}

export function Money({ fils }: { fils: number }) {
  return <span className="money">{formatMoney(fils)}</span>;
}

/** A gain or loss, signed and coloured, with its percentage when there is one. */
export function Gain({ fils, ratio }: { fils: number; ratio: number | null }) {
  const tone = fils > 0 ? "gain" : fils < 0 ? "loss" : "flat";
  const sign = fils > 0 ? "+" : fils < 0 ? "−" : "";
  return (
    <span className={`delta ${tone}`}>
      {sign}
      {formatMoney(Math.abs(fils))}
      {ratio !== null && <> ({formatPercent(ratio)})</>}
    </span>
  );
}

export function usePhotoUrl(
  store: PieceStore,
  id: string | undefined,
): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!id) {
      setUrl(null);
      return;
    }
    let made: string | null = null;
    let active = true;
    store.getPhoto(id).then((blob) => {
      if (!active || !blob) return;
      made = URL.createObjectURL(blob);
      setUrl(made);
    });
    return () => {
      active = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [store, id]);
  return url;
}

export function Photo({
  store,
  id,
  alt,
  className,
}: {
  store: PieceStore;
  id: string | undefined;
  alt: string;
  className: string;
}) {
  const url = usePhotoUrl(store, id);
  if (!url)
    return <span className={`${className} photo-empty`} aria-hidden="true" />;
  return <img className={className} src={url} alt={alt} />;
}

export function timeAgo(iso: string, now = new Date()): string {
  const minutes = Math.round((now.getTime() - Date.parse(iso)) / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  return new Date(iso).toLocaleDateString("en-AE", {
    day: "numeric",
    month: "short",
  });
}
