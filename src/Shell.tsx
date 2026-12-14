import { useLayoutEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import {
  Gem,
  HandCoins,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Settings as SettingsIcon,
  Sun,
  TrendingUp,
  User,
  X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import brandIcon from "../brand/logo/zewar.svg";
import { product } from "./product.ts";
import { hrefFor } from "./settings.ts";
import type { Route, Theme } from "./settings.ts";

type NavItem = {
  route: Route;
  label: string;
  icon: LucideIcon;
  matches: Route["name"][];
};

const COLLECTION: NavItem[] = [
  {
    route: { name: "portfolio" },
    label: "Portfolio",
    icon: LayoutDashboard,
    matches: ["portfolio", "landing"],
  },
  {
    route: { name: "pieces" },
    label: "Pieces",
    icon: Gem,
    matches: ["pieces", "piece", "new", "edit"],
  },
];

const TOOLS: NavItem[] = [
  {
    route: { name: "zakat" },
    label: "Zakat",
    icon: HandCoins,
    matches: ["zakat"],
  },
  {
    route: { name: "rates" },
    label: "Rates",
    icon: TrendingUp,
    matches: ["rates"],
  },
];

const NAV_GROUPS = [
  { label: "Collection", items: COLLECTION },
  { label: "Tools", items: TOOLS },
];

/** The first letter of the email, for the avatar. */
export function initialFrom(email: string | undefined): string {
  const letter = email?.trim().charAt(0);
  return letter ? letter.toUpperCase() : "?";
}

/** The part of an email before the @, shown as the account's name. */
export function nameFrom(email: string | undefined): string {
  const name = email?.split("@")[0]?.trim();
  return name || "Your account";
}

function Avatar({ email, size }: { email: string | undefined; size: number }) {
  return (
    <span
      className="avatar"
      aria-hidden="true"
      style={{ inlineSize: size, blockSize: size }}
    >
      {initialFrom(email)}
    </span>
  );
}

function ThemeButton({
  theme,
  onToggle,
}: {
  theme: Theme;
  onToggle: () => void;
}) {
  const next = theme === "light" ? "dark" : "light";
  const Icon = theme === "light" ? Moon : Sun;
  return (
    <button
      type="button"
      className="icon-button"
      aria-label={`Use the ${next} theme`}
      title={`Use the ${next} theme`}
      onClick={onToggle}
    >
      <Icon size={18} aria-hidden />
    </button>
  );
}

function Sidebar({
  route,
  email,
  onSignOut,
}: {
  route: Route;
  email: string | undefined;
  onSignOut: () => void;
}) {
  return (
    <aside className="sidebar">
      <a className="brand" href={hrefFor({ name: "portfolio" })}>
        <img
          className="brand-icon"
          src={brandIcon}
          alt=""
          width={30}
          height={30}
        />
        {product.name}
      </a>
      <nav aria-label="Main navigation">
        {NAV_GROUPS.map(({ label, items }) => (
          <div className="sidebar-group" key={label}>
            <div className="sidebar-label">{label}</div>
            {items.map(
              ({ route: target, label: name, icon: Icon, matches }) => {
                const active = matches.includes(route.name);
                return (
                  <a
                    key={name}
                    className={`nav-item${active ? " active" : ""}`}
                    href={hrefFor(target)}
                    aria-current={active ? "page" : undefined}
                  >
                    <Icon size={18} aria-hidden />
                    {name}
                  </a>
                );
              },
            )}
          </div>
        ))}
      </nav>
      <div className={`profile${route.name === "account" ? " is-active" : ""}`}>
        <a
          className="profile-trigger"
          href={hrefFor({ name: "account" })}
          aria-current={route.name === "account" ? "page" : undefined}
        >
          <Avatar email={email} size={34} />
          <span className="profile-meta">
            <b>{nameFrom(email)}</b>
            <small>Account</small>
          </span>
        </a>
        <a
          className={`icon-button${route.name === "settings" ? " active" : ""}`}
          href={hrefFor({ name: "settings" })}
          aria-label="Settings"
          title="Settings"
          aria-current={route.name === "settings" ? "page" : undefined}
        >
          <SettingsIcon size={18} aria-hidden />
        </a>
        <button
          type="button"
          className="icon-button"
          aria-label="Sign out"
          title="Sign out"
          onClick={onSignOut}
        >
          <LogOut size={18} aria-hidden />
        </button>
      </div>
    </aside>
  );
}

function Topbar({
  title,
  email,
  theme,
  onToggleTheme,
}: {
  title: string;
  email: string | undefined;
  theme: Theme;
  onToggleTheme: () => void;
}) {
  return (
    <header className="topbar">
      <span className="topbar-trail">
        <a className="topbar-brand" href={hrefFor({ name: "portfolio" })}>
          <img
            className="brand-icon"
            src={brandIcon}
            alt=""
            width={26}
            height={26}
          />
          <span>{product.name}</span>
        </a>
        <span className="slash" aria-hidden="true">
          /
        </span>
        <b>{title}</b>
      </span>
      <div className="topbar-right">
        <ThemeButton theme={theme} onToggle={onToggleTheme} />
        <a
          className="icon-button topbar-settings"
          href={hrefFor({ name: "settings" })}
          aria-label="Settings"
          title="Settings"
        >
          <SettingsIcon size={18} aria-hidden />
        </a>
        <a
          className="avatar-link"
          href={hrefFor({ name: "account" })}
          aria-label="Account"
          title={email}
        >
          <Avatar email={email} size={32} />
        </a>
      </div>
    </header>
  );
}

const MOBILE_TABS: NavItem[] = [...COLLECTION, ...TOOLS];
const MORE_ROUTES: Route["name"][] = ["account", "settings"];

function MobileNav({
  route,
  email,
  theme,
  onToggleTheme,
  onSignOut,
}: {
  route: Route;
  email: string | undefined;
  theme: Theme;
  onToggleTheme: () => void;
  onSignOut: () => void;
}) {
  const [moreOpen, setMoreOpen] = useState(false);
  const sheet = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = sheet.current;
    if (!moreOpen || !dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, [moreOpen]);
  const moreActive = MORE_ROUTES.includes(route.name);
  const close = () => setMoreOpen(false);
  const next = theme === "light" ? "dark" : "light";
  const ThemeIcon = theme === "light" ? Moon : Sun;

  return (
    <>
      <nav className="mobile-nav" aria-label="Main navigation">
        {MOBILE_TABS.map(({ route: target, label, icon: Icon, matches }) => {
          const active = matches.includes(route.name);
          return (
            <a
              key={label}
              className={`mobile-nav-btn${active ? " is-active" : ""}`}
              href={hrefFor(target)}
              aria-current={active ? "page" : undefined}
            >
              <Icon size={20} aria-hidden />
              <span>{label}</span>
            </a>
          );
        })}
        <button
          type="button"
          className={`mobile-nav-btn${moreActive || moreOpen ? " is-active" : ""}`}
          aria-expanded={moreOpen}
          onClick={() => setMoreOpen((open) => !open)}
        >
          <Menu size={20} aria-hidden />
          <span>More</span>
        </button>
      </nav>
      {moreOpen && (
        <dialog
          ref={sheet}
          className="sheet-backdrop"
          aria-label="More"
          onCancel={close}
          onClick={close}
        >
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-handle" aria-hidden="true" />
            <div className="sheet-head">
              <Avatar email={email} size={40} />
              <div className="sheet-title">
                <span className="sidebar-label">Signed in</span>
                <h3>{nameFrom(email)}</h3>
              </div>
              <button
                type="button"
                className="icon-button"
                aria-label="Close"
                onClick={close}
              >
                <X size={18} aria-hidden />
              </button>
            </div>
            <div className="sheet-list">
              <a
                className="sheet-row"
                href={hrefFor({ name: "account" })}
                onClick={close}
              >
                <User size={18} aria-hidden />
                <span>Account</span>
              </a>
              <a
                className="sheet-row"
                href={hrefFor({ name: "settings" })}
                onClick={close}
              >
                <SettingsIcon size={18} aria-hidden />
                <span>Settings</span>
              </a>
              <button
                type="button"
                className="sheet-row"
                onClick={() => {
                  onToggleTheme();
                  close();
                }}
              >
                <ThemeIcon size={18} aria-hidden />
                <span>Use the {next} theme</span>
              </button>
              <button
                type="button"
                className="sheet-row is-danger"
                onClick={() => {
                  close();
                  onSignOut();
                }}
              >
                <LogOut size={18} aria-hidden />
                <span>Sign out</span>
              </button>
            </div>
          </div>
        </dialog>
      )}
    </>
  );
}

/** The signed-in app: a sidebar on wide screens, a bottom bar on phones. */
export function Shell({
  route,
  title,
  email,
  theme,
  onToggleTheme,
  onSignOut,
  children,
}: {
  route: Route;
  title: string;
  email: string | undefined;
  theme: Theme;
  onToggleTheme: () => void;
  onSignOut: () => void;
  children: ReactNode;
}) {
  return (
    <div className="shell">
      <Sidebar route={route} email={email} onSignOut={onSignOut} />
      <main className="workspace">
        <Topbar
          title={title}
          email={email}
          theme={theme}
          onToggleTheme={onToggleTheme}
        />
        <div className="content">{children}</div>
      </main>
      <MobileNav
        route={route}
        email={email}
        theme={theme}
        onToggleTheme={onToggleTheme}
        onSignOut={onSignOut}
      />
    </div>
  );
}

export { ThemeButton };
