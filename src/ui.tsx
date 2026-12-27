import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { Amount, Card, Heading, Image, Link, Text } from "@silsilalabs/ui";
import type { CardProps, ImageProps } from "@silsilalabs/ui";
import { formatPercent } from "./metals.ts";
import type { Piece } from "./metals.ts";
import { PieceIcon } from "./PieceIcon.tsx";
import { shownIcon } from "./pieceIcons.ts";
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

/** The page's title, focused after each route change, with an optional line and actions. */
export function PageHeader({
  title,
  description,
  back,
  actions,
}: {
  title: ReactNode;
  description?: ReactNode;
  /** A link up one level, shown above the title. */
  back?: { href: string; label: string };
  actions?: ReactNode;
}) {
  return (
    <header className="page-header">
      <div className="page-header-text">
        {back && (
          <Link tone="muted" className="page-header-back" href={back.href}>
            {back.label}
          </Link>
        )}
        <Heading level={1} id="page-title" tabIndex={-1}>
          {title}
        </Heading>
        {description && <Text tone="muted">{description}</Text>}
      </div>
      {actions && <div className="page-header-actions">{actions}</div>}
    </header>
  );
}

export function Money({
  fils,
  size,
}: {
  fils: number;
  size?: "sm" | "md" | "lg";
}) {
  return <Amount value={fils} size={size ?? "md"} />;
}

/** A gain or loss, signed and coloured, with its percentage when there is one. */
export function Gain({ fils, ratio }: { fils: number; ratio: number | null }) {
  const tone = fils > 0 ? "gain" : fils < 0 ? "loss" : "flat";
  return (
    <span className={`delta ${tone}`}>
      {/* Coloured by `.delta` with Zewar's gain and loss tokens, signed from the value. */}
      <Amount value={fils} size="sm" showSign={fils !== 0} />
      {ratio !== null && <> ({formatPercent(ratio)})</>}
    </span>
  );
}

export function usePhotoUrl(
  store: PieceStore,
  id: string | undefined,
  small = false,
): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!id) {
      setUrl(null);
      return;
    }
    let made: string | null = null;
    let active = true;
    const photo =
      small && store.getThumb ? store.getThumb(id) : store.getPhoto(id);
    photo.then((blob) => {
      if (!active || !blob) return;
      made = URL.createObjectURL(blob);
      setUrl(made);
    });
    return () => {
      active = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [store, id, small]);
  return url;
}

export function Photo({
  store,
  id,
  alt,
  className,
  radius = "card",
  small = false,
}: {
  store: PieceStore;
  id: string | undefined;
  alt: string;
  className: string;
  radius?: NonNullable<ImageProps["radius"]>;
  /** Shows the small copy, for a list. */
  small?: boolean;
}) {
  const url = usePhotoUrl(store, id, small);
  if (!url)
    return <span className={`${className} photo-empty`} aria-hidden="true" />;
  return (
    <Image
      className={className}
      src={url}
      alt={alt}
      ratio={1}
      radius={radius}
      // The photo is already in memory, so there is nothing to put off.
      loading="eager"
    />
  );
}

/** A piece's small picture in a list: its first photo, or its shape when it has none. */
export function PieceThumb({
  store,
  piece,
}: {
  store: PieceStore;
  piece: Piece;
}) {
  const [photo] = piece.photoIds;
  return photo ? (
    <Photo
      store={store}
      id={photo}
      alt=""
      className="thumb"
      radius="control"
      small
    />
  ) : (
    <span className="thumb icon-tile">
      <PieceIcon icon={shownIcon(piece)} />
    </span>
  );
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
