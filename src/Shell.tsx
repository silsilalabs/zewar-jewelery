import { useState } from "react";
import type { ReactNode } from "react";
import {
  AppShell,
  Avatar,
  Breadcrumbs,
  Button,
  ButtonLink,
  Logo,
  IconButton,
  Sheet,
  Stack,
  Text,
} from "@silsilalabs/ui";
import type { NavItem as LibraryNavItem } from "@silsilalabs/ui";
import {
  ChartNoAxesCombined,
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
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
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
    matches: ["pieces", "piece", "new", "manyPieces", "edit"],
  },
  {
    route: { name: "investments" },
    label: "Investments",
    icon: ChartNoAxesCombined,
    matches: [
      "investments",
      "newInvestment",
      "manyInvestments",
      "investment",
      "editInvestment",
    ],
  },
];

const ZAKAT: NavItem = {
  route: { name: "zakat" },
  label: "Zakat",
  icon: HandCoins,
  matches: ["zakat"],
};
const RATES: NavItem = {
  route: { name: "rates" },
  label: "Rates",
  icon: TrendingUp,
  matches: ["rates"],
};
const TOOLS: NavItem[] = [ZAKAT, RATES];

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

/** Who the app is showing: a signed-in account, or the demo collection. */
export type Who = {
  name: string;
  initial: string;
  /** Under the name in the sidebar. */
  caption: string;
  /** Above the name in the phone's More sheet. */
  status: string;
  /** Hover text on the avatar. */
  title: string | undefined;
  signOutLabel: string;
};

export function whoFor(email: string | undefined): Who {
  return {
    name: nameFrom(email),
    initial: initialFrom(email),
    caption: "Account",
    status: "Signed in",
    title: email,
    signOutLabel: "Sign out",
  };
}

export const DEMO_WHO: Who = {
  name: "Demo",
  initial: "D",
  caption: "Sample",
  status: "Exploring",
  title: "Demo collection",
  signOutLabel: "Leave the demo",
};

function ThemeButton({
  theme,
  onToggle,
}: {
  theme: Theme;
  onToggle: () => void;
}) {
  const next = theme === "light" ? "dark" : "light";
  return (
    <IconButton
      icon={theme === "light" ? Moon : Sun}
      label={`Use the ${next} theme`}
      title={`Use the ${next} theme`}
      variant="ghost"
      size="sm"
      onClick={onToggle}
    />
  );
}

function Brand() {
  return (
    <a className="shell-brand" href={hrefFor({ name: "portfolio" })}>
      <Logo brand="zewar" variant="mark" decorative />
      {product.name}
    </a>
  );
}

function navItem(
  { route: target, label, icon, matches }: NavItem,
  route: Route,
): LibraryNavItem {
  return {
    id: target.name,
    label,
    icon,
    href: hrefFor(target),
    active: matches.includes(route.name),
  };
}

/** The account at the foot of the sidebar, with Settings and signing out beside it. */
function Profile({
  route,
  who,
  onSignOut,
}: {
  route: Route;
  who: Who;
  onSignOut: () => void;
}) {
  const here = route.name === "account";
  const settings = route.name === "settings";
  return (
    <div className="shell-profile">
      <a
        className="shell-profile-link"
        href={hrefFor({ name: "account" })}
        aria-current={here ? "page" : undefined}
        title={who.title}
      >
        <Avatar name={who.name} size="sm" aria-hidden="true" />
        <span className="shell-profile-meta">
          <Text as="span" weight="semibold" truncate>
            {who.name}
          </Text>
          <Text as="span" variant="caption" tone="muted">
            {who.caption}
          </Text>
        </span>
      </a>
      <ButtonLink
        variant={settings ? "secondary" : "ghost"}
        size="sm"
        iconOnly
        href={hrefFor({ name: "settings" })}
        aria-label="Settings"
        title="Settings"
        aria-current={settings ? "page" : undefined}
        leadingIcon={SettingsIcon}
      />
      <IconButton
        icon={LogOut}
        label={who.signOutLabel}
        title={who.signOutLabel}
        variant="ghost"
        size="sm"
        onClick={onSignOut}
      />
    </div>
  );
}

// A phone's bar has room for five, so Rates sits in the More sheet there.
const MOBILE_TABS: NavItem[] = [...COLLECTION, ZAKAT];
const MORE_ROUTES: Route["name"][] = ["rates", "account", "settings"];

/** The phone's More sheet: rates, account, settings, theme and signing out. */
function MoreSheet({
  open,
  onOpenChange,
  who,
  theme,
  onToggleTheme,
  onSignOut,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  who: Who;
  theme: Theme;
  onToggleTheme: () => void;
  onSignOut: () => void;
}) {
  const close = () => onOpenChange(false);
  const next = theme === "light" ? "dark" : "light";
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={who.name}
      description={who.status}
      size="sm"
    >
      <Stack gap="2">
        <ButtonLink
          variant="ghost"
          className="sheet-row"
          href={hrefFor(RATES.route)}
          onClick={close}
          leadingIcon={RATES.icon}
        >
          {RATES.label}
        </ButtonLink>
        <ButtonLink
          variant="ghost"
          className="sheet-row"
          href={hrefFor({ name: "account" })}
          onClick={close}
          leadingIcon={User}
        >
          Account
        </ButtonLink>
        <ButtonLink
          variant="ghost"
          className="sheet-row"
          href={hrefFor({ name: "settings" })}
          onClick={close}
          leadingIcon={SettingsIcon}
        >
          Settings
        </ButtonLink>
        <Button
          variant="ghost"
          className="sheet-row"
          leadingIcon={theme === "light" ? Moon : Sun}
          onClick={() => {
            onToggleTheme();
            close();
          }}
        >
          Use the {next} theme
        </Button>
        <Button
          variant="ghost"
          className="sheet-row sheet-row-danger"
          leadingIcon={LogOut}
          onClick={() => {
            close();
            onSignOut();
          }}
        >
          {who.signOutLabel}
        </Button>
      </Stack>
    </Sheet>
  );
}

/** The signed-in app: the library's AppShell, a sidebar on wide screens and a bottom bar on phones. */
export function Shell({
  route,
  title,
  who,
  theme,
  onToggleTheme,
  onSignOut,
  banner,
  children,
}: {
  route: Route;
  title: string;
  who: Who;
  theme: Theme;
  onToggleTheme: () => void;
  onSignOut: () => void;
  /** Shown above every page, such as the demo's note. */
  banner?: ReactNode;
  children: ReactNode;
}) {
  const [moreOpen, setMoreOpen] = useState(false);
  const moreHere = MORE_ROUTES.includes(route.name);
  return (
    <>
      <AppShell
        brand={<Brand />}
        sidebarGroups={NAV_GROUPS.map(({ label, items }) => ({
          id: label,
          label,
          items: items.map((item) => navItem(item, route)),
        }))}
        sidebarFooter={
          <Profile route={route} who={who} onSignOut={onSignOut} />
        }
        bottomNavItems={[
          ...MOBILE_TABS.map((item) => navItem(item, route)),
          {
            id: "more",
            label: "More",
            icon: Menu,
            // The library marks an item as either the current page or an opener, so on
            // Rates, Account and Settings a closed More shows as current.
            ...(moreHere && !moreOpen
              ? { active: true }
              : { expanded: moreOpen }),
            onClick: () => setMoreOpen((open) => !open),
          },
        ]}
        topBar={{
          compactOnScroll: false,
          leading: (
            <Breadcrumbs
              className="shell-trail"
              items={[
                { label: product.name, href: hrefFor({ name: "portfolio" }) },
                { label: title },
              ]}
            />
          ),
          actions: (
            <>
              <ThemeButton theme={theme} onToggle={onToggleTheme} />
              <a
                className="shell-avatar-link"
                href={hrefFor({ name: "account" })}
                aria-label="Account"
                title={who.title}
              >
                <Avatar name={who.name} size="sm" aria-hidden="true" />
              </a>
            </>
          ),
        }}
        banner={banner}
      >
        {children}
      </AppShell>
      <MoreSheet
        open={moreOpen}
        onOpenChange={setMoreOpen}
        who={who}
        theme={theme}
        onToggleTheme={onToggleTheme}
        onSignOut={onSignOut}
      />
    </>
  );
}

export { ThemeButton };
