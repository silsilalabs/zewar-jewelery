import { useEffect, useState } from "react";
import type { AnchorHTMLAttributes, ReactNode } from "react";
import { Amount, Card, Heading, Icon, Link, Text } from "@silsilalabs/ui";
import type { CardProps } from "@silsilalabs/ui";
import type { LucideIcon } from "lucide-react";
import { formatPercent } from "./metals.ts";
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

/**
 * A link that looks like the library's Button. Zewar navigates by hash links, so
 * a page change stays a real link (open in a new tab, copy the address).
 */
export function ButtonLink({
  variant = "secondary",
  size = "md",
  leadingIcon,
  className,
  children,
  ...props
}: AnchorHTMLAttributes<HTMLAnchorElement> & {
  variant?: "primary" | "secondary" | "ghost" | "text";
  size?: "sm" | "md";
  leadingIcon?: LucideIcon;
}) {
  const classes = `sl-button sl-button--${variant} sl-button--${size}`;
  return (
    <a className={className ? `${classes} ${className}` : classes} {...props}>
      {leadingIcon && <Icon icon={leadingIcon} size="sm" />}
      {children}
    </a>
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
